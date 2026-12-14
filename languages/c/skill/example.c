/**
 * @file
 * @author Perijn Huijser
 * @brief Map raw codec status bytes to pipeline stages.
 *
 * @details
 *     status_stage expands a raw byte into the pipeline stage that
 *     produced it. A caller feeds the byte off the wire in and gets a
 *     stage index back; an unknown byte maps to STAGE_NONE so the caller
 *     logs the raw value instead of guessing. frame_parse reads the
 *     two header bytes of a message into a Frame so routing never
 *     touches the raw buffer twice.
 *
 *     Quickstart — decode one frame at the ingest edge:
 *
 *         Frame frame;
 *         if (frame_parse(raw, &frame) == 0)
 *             route(status_stage(frame.status), &frame);
 *         else
 *             log_reject(raw[0]);
 *
 * @changelog
 *     2026-08: Added STATUS_BUSY 0x04; it names no stage.
 */

#include <stdint.h>

/** Stage index for bytes no stage produced; log the raw byte, never guess. */
#define STAGE_NONE (-1)

/** Stage index reported for STATUS_INGEST_FAILED. Fixed protocol value. */
#define STAGE_INGEST 0

/** Stage index reported for STATUS_DECODE_FAILED. Fixed protocol value. */
#define STAGE_DECODE 1

/** Stage index reported for STATUS_SINK_FULL. Fixed protocol value. */
#define STAGE_SINK 2

/**
 * @brief Status bytes a peer puts in byte 0 of a message header.
 *
 * Each byte names the stage whose condition it reports; status_stage
 * maps it back to that stage's index. The numbering is the protocol:
 * renumbering a value renumbers every log that recorded it.
 *
 * @see status_stage
 */
typedef enum Status {
	STATUS_INGEST_FAILED = 0x01, /**< Ingest cut a frame short. */
	STATUS_DECODE_FAILED = 0x02, /**< Decode could not expand a frame. */
	STATUS_SINK_FULL     = 0x03, /**< Sink refused; apply back-pressure. */
	STATUS_BUSY          = 0x04, /**< Peer throttled; names no stage. */
} Status;

/**
 * @brief The two header bytes of one wire message.
 *
 * Obtained from frame_parse and nothing else; plain values, so a copy
 * is valid to keep after the buffer it was read from is reused.
 *
 * @par Example — reading a header at the edge
 * @code
 * Frame frame;
 * if (frame_parse(raw, &frame) == 0)
 *     route(status_stage(frame.status), &frame);
 * @endcode
 */
typedef struct Frame {
	/** Status byte; one of @ref Status. */
	uint8_t status;
	/** Sequence byte; header byte 1, copied through untouched. */
	uint8_t sequence;
} Frame;

/**
 * @brief Map a status byte to the pipeline stage that produced it.
 *
 * @param status (in) uint8_t: wire byte; one of @ref Status
 *
 * @return int: the stage index of the producing stage
 * @retval STAGE_NONE  STATUS_BUSY or a byte @ref Status does not list
 *
 * @par Example — both outcomes
 * @code
 * status_stage(STATUS_SINK_FULL);  // STAGE_SINK (2): route downstream
 * status_stage(STATUS_BUSY);       // STAGE_NONE (-1): log, do not guess
 * @endcode
 */
int status_stage(uint8_t status) {
	switch (status) {
	case STATUS_INGEST_FAILED:
		return STAGE_INGEST;
	case STATUS_DECODE_FAILED:
		return STAGE_DECODE;
	case STATUS_SINK_FULL:
		return STAGE_SINK;
	default:
		// STATUS_BUSY throttles; it names no stage, so neither does an
		// unknown byte. The caller tells them apart by logging the raw
		// value the doc above promises it has.
		return STAGE_NONE;
	}
}

/**
 * @brief Read a frame header from the first two bytes of a message.
 *
 * @param raw (in)  const uint8_t*: at least two readable bytes
 * @param out (out) Frame*:         filled only on success
 *
 * @return int: 0 when the header parsed
 * @retval -1  raw[0] is not a @ref Status value; out is left untouched
 *
 * @par Example — the failure channel
 * @code
 * Frame frame;
 * if (frame_parse(raw, &frame) != 0)
 *     log_reject(raw[0]);  // header rejected; frame untouched
 * @endcode
 */
int frame_parse(const uint8_t* raw, Frame* out) {
	switch (raw[0]) {
	case STATUS_INGEST_FAILED:
	case STATUS_DECODE_FAILED:
	case STATUS_SINK_FULL:
	case STATUS_BUSY:
		out->status   = raw[0];
		out->sequence = raw[1];
		return 0;
	default:
		return -1;
	}
}
