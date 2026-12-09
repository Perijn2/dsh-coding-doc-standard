//! Author: Perijn Huijser
//! Summary: Retry a flaky network call with a bounded backoff.
//!
//! Description:
//!     call_with_retry runs a fetch function and tries it again when it
//!     fails with a transient error. The attempt limit is yours to pick
//!     with Budget; the RetryReport it hands back tells you what actually
//!     happened.
//!
//! Quickstart — wrap the real call once at the request layer:
//!
//! ```text
//! use example::{call_with_retry, Budget};
//!
//! let report = call_with_retry(fetch_status, Budget::Fast);
//! if report.ok {
//!     println!("status: {:?}", report.summary);
//! } else {
//!     eprintln!("status unavailable: {:?}", report.last_error);
//! }
//! ```
//!
//! A failed report still carries last_error, so log it, never discard it.
//! Callers with a human waiting use Budget::Fast; batch jobs that can
//! afford to block for about 45 s use Budget::Patient.
//!
//! Changelog:
//!     2026-08: Added Budget::Once for callers that only log.

use std::thread;
use std::time::Duration;

/// Seconds to wait between attempts. The network team's dashboard times
/// out at 10 s; waiting longer risks a second timeout stacking on the
/// first. Range 1..9. Change only together with the dashboard timeout.
pub const ATTEMPT_INTERVAL_SECONDS: f64 = 5.0;

/// Pick how many attempts one call may spend.
///
/// Chosen by caller patience, never by the callee. The value is read once
/// per call, so one `Budget` can be shared everywhere.
///
/// # Examples
///
/// ```text
/// HTTP handler with a user waiting   -> Budget::Fast
/// nightly reconciliation job          -> Budget::Patient
/// fire-and-forget analytics ping      -> Budget::Once
/// ```
pub enum Budget {
    /// No retries: callers that only log the outcome anyway.
    Once = 1,
    /// Two retries: interactive callers waiting on the result.
    Fast = 3,
    /// Nine retries: batch jobs, no human on the other end.
    Patient = 10,
}

/// Return this from a fetch function to ask for a retry.
///
/// Every `Err` the wrapped fetch returns is a retry candidate: the budget
/// bounds how many attempts the run spends, and a failed run always ends
/// in a failed `RetryReport` rather than a propagated error.
#[derive(Debug)]
pub struct TransientNetworkError;

/// Outcome of one `call_with_retry` run; read-only once the call returns.
///
/// Obtained from `call_with_retry` and nothing else — building one by hand
/// misrepresents a run that never happened. It holds no connection or
/// timer, so it is safe to keep, share between threads, and read later.
///
/// # Examples
///
/// ```text
/// let report = call_with_retry(fetch_status, Budget::Fast);
/// println!("{} {} {:?} {:?}", report.attempts, report.ok, report.last_error, report.summary);
/// // 3 false Some(TransientNetworkError) None  <- every attempt failed; the last failure stays in the report
/// ```
#[derive(Debug)]
pub struct RetryReport {
    /// True when any attempt succeeded.
    pub ok: bool,
    /// Attempts actually spent, 1 up to the `Budget`.
    pub attempts: u32,
    /// The final attempt's failure; `None` when `ok`.
    pub last_error: Option<TransientNetworkError>,
    /// The successful return value of the wrapped function; `None` when
    /// not `ok`.
    pub summary: Option<String>,
}

/// Run fetch, retrying transient failures within the budget.
///
/// # Parameters
///
/// * `fetch` (in) - Zero-argument closure performing the network call. It
///     must be safe to call more than once without side effects — POST
///     writes are not. Every `Err` it returns is a retry candidate.
/// * `budget` (in) - Attempts allowed; see `Budget`.
///
/// # Returns
///
/// A `RetryReport`, always. `ok` is true when some attempt returned; when
/// every attempt failed, `ok` is false and `last_error` carries the final
/// failure. The function never panics: a failed run ends in the report,
/// never in a propagated error.
///
/// # Examples
///
/// ```
/// # use example::{call_with_retry, Budget};
/// let report = call_with_retry(|| Ok(String::from("status ok")), Budget::Once);
/// assert!(report.ok);
/// assert_eq!(report.attempts, 1);
/// assert!(report.last_error.is_none());
/// assert_eq!(report.summary, Some(String::from("status ok")));
/// ```
///
/// Every attempt fails; the report still carries the last failure.
///
/// ```
/// # use example::{call_with_retry, Budget, TransientNetworkError};
/// let report = call_with_retry(|| Err(TransientNetworkError), Budget::Once);
/// assert!(!report.ok);
/// assert_eq!(report.attempts, 1);
/// assert!(report.last_error.is_some());
/// assert_eq!(report.summary, None);
/// ```
///
/// # Notes
///
/// Waits `ATTEMPT_INTERVAL_SECONDS` between attempts, so `Budget::Patient`
/// can block for about 45 s.
pub fn call_with_retry(
    mut fetch: impl FnMut() -> Result<String, TransientNetworkError>,
    budget: Budget,
) -> RetryReport {
    let attempts_allowed = budget as u32;
    let mut last_error = None;
    for attempt in 1..=attempts_allowed {
        match fetch() {
            Ok(value) => {
                return RetryReport {
                    ok: true,
                    attempts: attempt,
                    last_error: None,
                    summary: Some(value),
                };
            }
            Err(error) => {
                last_error = Some(error);
                if attempt < attempts_allowed {
                    thread::sleep(Duration::from_secs_f64(ATTEMPT_INTERVAL_SECONDS));
                }
            }
        }
    }
    RetryReport {
        ok: false,
        attempts: attempts_allowed,
        last_error,
        summary: None,
    }
}
