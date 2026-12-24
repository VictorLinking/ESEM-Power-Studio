# Validation status and protocol — ESEMpower 0.12.0

Run `node tests/planning.mjs` and `node tests/metrics.mjs` for deterministic decision checks. These fixtures do not validate estimation.

**Experimental; not certified for research decisions.**

See [AUDIT.md](AUDIT.md) and [paired results](tests/ordinal-pairs.csv) for completed checks. Ordinal invariance decisions require independent checks. Historical pairs reflect earlier engines.

## Reproduce the development checks
Run from the extracted site root with a compatible R installation and Node.js. Example commands for a Unix shell follow.

    Rscript tests/ordinal-diagnostics.R
    Rscript tests/orientation.R
    Rscript tests/ordinal-reference.R esem 3 2500
    Rscript tests/ordinal-reference.R besem 2 2500
    node tests/metrics.mjs
    node tests/audit.mjs
    Rscript tests/compatibility.R
    Rscript tests/guards.R
    Rscript tests/population.R
    Rscript tests/scientific.R
    Rscript tests/smoke.R
    Rscript tests/sensitivity.R
    Rscript tests/grid.R 2 all pilot-results
    Rscript tests/environment.R pilot-results/environment.txt
    node tests/paired.mjs /path/to/examples/pairs > paired-checks.json
    Rscript tests/recovery.R browser.esempower audit.json

The smoke script has a known failing assertion. The sensitivity script records alternative fits including failed settings. The grid requires a new directory and can take a long time. Replace all with esem, besem, second or invariance to select one model. Each grid runs both indicator types, seeds 2026 and 8731, and sample sizes 500 and 1500. Metric invariance uses effects 0 and 0.15. RDS files retain all attempts. CSV files contain descriptive results for scenarios with valid fits. Their 95% intervals refer to coverage of loading targets. Fixed coefficients lack usable SEs. The grid reports all entries, while the web audit filters to selected targets and matched positive SEs.

The recovery command accepts paths to a project and its Validation audit JSON. It independently recomputes browser summaries in R from the same raw attempts, including a direct leave-one-out calculation where available. Run time can increase quadratically with attempts for this cross-check. The paired checker verifies design and engine identity across both files and this release, and returns nonzero for status differences, numeric availability disagreements or zero valid pairs. Inspect continuous differences separately. No tolerance has been established. To repeat a pair, open its browser project in Validation and use the native JSON, or execute its simulation.R in a fresh working directory to regenerate that JSON. To regenerate browser attempts use Home, open the project, duplicate its design, enable individual storage and run it. Keep the same seed. The shared engine limits what agreement establishes.

## Validation protocol before scientific release
1. Install compatible packages in native R. Save `sessionInfo()` and dependency versions. Run `Rscript tests/compatibility.R`, `Rscript tests/scientific.R`, and `Rscript tests/smoke.R`. Investigate every failure instead of loosening checks merely to obtain output.
2. Check generated continuous covariance against Lambda Phi Lambda' + Theta, threshold/category behavior for normal ordinal responses, nonnormal distribution assumptions, and group-specific loadings/intercepts/thresholds. Compare against independent generators. Use many replications and assess Monte Carlo uncertainty.
3. Compare the numerical population rotation with independent rotation software under identical targets and normalization. Evaluate the effect of local minima and finite sample SE recovery. Validate asymptotic equivalence under Gaussian thresholds and investigate nonnormal misspecification.
4. Validate robust nested invariance tests (including null Type I error and nonzero violations) against native lavaan/bifactory and, if available, Mplus, with matching identification, scaling, thresholds and group order. Test empty categories and failed fits. Ordinal strict alternatives are intentionally unsupported; nonnormal ordinal latent responses may violate the model.
5. Validate anchored second-order models against independently generated hierarchical data, including marker scaling, zero cross-loadings of anchors, higher-order loadings and disturbance variances. A full-rank Lambda does not by itself establish model identification; examine information matrices, degrees of freedom, sensitivity to starting values and alternative solutions. Four or more first-order factors are preferable for testing hierarchical restrictions.
6. Run identical configurations in native R and the published HTTPS webR site. Verify numerical tolerance, package versions and the reference; compare continuous versus paused/resumed and different batch sizes. Compare exports after changing the live interface. Deliberately trigger HTTP errors, missing functions, failed fits and version changes.
7. Select an immutable compatible package snapshot and specific webR runtime. Record package artifacts/checksums, runtime and engine hash. Confirm that the exact environment reproduces reference benchmarks. Only after these tests pass should it be described as a validated environment. The user-selected snapshot option in this release is not such a certification.
8. Evaluate the N grid using sufficient replicates, uncertainty measures, and independent confirmation at the candidate and next lower evaluated N. Assess the sensitivity to plausible population loadings and alternative models. Report marginal Monte Carlo intervals, not simultaneous confidence guarantees. Benchmark time/memory for continuous/ordinal and multi-group models; measure the actual browser rather than assuming performance.

## Remaining limitations
- Joint ordinal EFA rotation has stationarity checks. Independent recovery, adjusted tests, precision and browser equivalence across settings remain open.
- MC screening covers binomial proportions and mean bias, but not simultaneous inference or uncertainty intervals for the SE-bias and congruence point criteria. The candidate is a screening result, not proof of adequacy.
- Dynamic compatibility remains the default. No certified pinned package repository is bundled. A user-selected release and repository allow pinning; a URL alone does not prove a repository is immutable. Engine and package metadata are not equivalent to an archived binary environment.
- Up to four webR instances can process a batch. Stop discards an incomplete batch. Batches keep the interface responsive; the reference calibration itself can take time and cannot be paused midway. Native Classic uses package controls for sample rotation. Independent confirmation is implemented as a separate run, not an automatic proof or combined result.