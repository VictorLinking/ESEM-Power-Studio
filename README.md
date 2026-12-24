# ESEMpower 0.12.0 · Experimental

See [planning](manual.html#planning) and [decision rules](methods.html#planning). Both R engines changed. Run `node tests/recovery.mjs` for practical decision checks. Custom targets require this release or later.

Read [the upgrade guide](manual.html#ordinal-0100) and [ordinal methods](methods.html#ordinal-0100). Keep both R files. Older projects remain inspectable. Do not mix engines within one experiment.

Browser-based Monte Carlo sample size planning for ESEM, bifactor ESEM, measurement invariance, and anchored second-order measurement models. English responsive HTML/CSS/JavaScript interface; statistical computation in R through webR and bifactory.

## Validation workspace
Keep validation.html, validation.js, audit.mjs, benchmarks/ and tests/ alongside the other files. Serve JavaScript modules with a JavaScript MIME type. Upload the contents of the site ZIP at the root of the Pages branch including .nojekyll. Do not upload the separate examples archive. Open Validation to start a pilot or compare a saved run. The optional environment file checks recorded versions before a new simulation. It does not supply or install frozen binaries. Use a fresh project for this engine. See VALIDATION.md for reproducible commands.

## Ordinal research release
Read AUDIT.md first. Classic and Bifactor default to a direct lavaan EFA block. Native bifactory is optional. Invariance uses bifactory with bordered rotation inference. Open a completed study to inspect diagnostic counts and numerical checks. Select individual storage before running to compare per-attempt estimates with the exported R script. Earlier studies should be regenerated for this release. Existing file names preserve Pages links.
## Workspace
Upload the entire extracted directory, including the new JS modules, jszip.min.js, JSZip-LICENSE.md, AUDIT.md, manual.html, methods.html and source.zip. No build or write access to GitHub is required. See [Manual](manual.html) and [Methods](methods.html). Use separate site origins for untrusted applications. No project data is sent by the app. Remote code and binary repositories must be trusted.
## Publish on GitHub Pages

1. Create a public repository, for example `esempower`, or use your existing repository.
2. Extract the ZIP and upload its **contents** to the repository root, including `index.html`, `esem.html`, `invariancia.html`, `bifactor.html`, `segunda-ordem.html`, `style.css`, `app.js`, `R/`, `tests/`, `README.md`, and `.nojekyll`. Original page filenames are retained to preserve existing links.
3. Under Settings → Pages, select Deploy from a branch, branch `main`, and `/ (root)`. Save.
4. Open the published URL shown by GitHub. Do not open `index.html` via `file://`: JavaScript modules and fetching R code require HTTP(S). Refresh the browser after updating.
5. Under Local processing → Advanced R engine settings, select Test engine and packages. Confirm API compatibility for the selected model before running a simulation. Validate the estimates before scientific use.

## Development and validation

For a local interface test, run `python -m http.server 8000` from the repository root and visit `http://localhost:8000`. Internet access is required to load webR and package binaries initially. The application does not upload simulated data to a server. Compatibility mode uses the webR CDN (`latest`) by default. Advanced settings accept an explicit release and a compatible snapshot URL without fallback to a moving default repository in pinned mode. A validated, immutable binary snapshot is not provided. See VALIDATION.md.

The methodological reference is the bifactory 0.6.2 manual (which requires lavaan >= 0.7-2). Other versions are accepted when the selected model's required functions and explicit arguments are available. Dependencies declared by the packages remain mandatory. The manual states that bifactory itself requires no compilation, but dependencies may require Wasm binaries. The webR repository provided bifactory 0.6.0 in our spot checks. Availability can change. If necessary, supply a compatible webR binary repository in the advanced settings, or prepare a Wasm build externally. Ordinary CRAN is not a substitute for compatible Wasm binaries.

Install the relevant packages in native R and execute `Rscript tests/compatibility.R` and `Rscript tests/smoke.R`. The former tests API gating with mock packages; the latter exercises the statistical engine. Neither is a complete scientific validation. Export the R script from the interface to reproduce the experiment and retrieve replication-level data. Compare results in native R and the browser with pinned package versions. Validate convergence, parameter recovery, standard errors, coverage, Monte Carlo precision, factor alignment, fit indices, and performance against reference results before scientific use. Read AUDIT.md for limited paired checks and unresolved ordinal issues.

## Scope

- Continuous ESEM (ML/MLR), ordinal ESEM (WLSMV), continuous B-ESEM (ML/MLR), and ordinal B-ESEM (joint WLSMV exploratory block).
- Editable Lambda/Phi matrices, item domains, normal/t/chi-square innovations, fixed ordinal thresholds, candidate sample sizes, replications, seeds, and configurable criteria.
- Asynchronous batches, progress monitoring, pause/resume between batches, local and JSON checkpoints, tables, charts, CSV and R script export.
- Ordinal candidates are conditional on the selected criteria. See methods.html for the diagnostic procedures.
- Measurement invariance: two groups via `specify_model` and `esem_invariance` (`cores=1`). N is total; the group-1 proportion, comparison level, and magnitude of violation are configurable. Each replication fits the full configural–metric–scalar–strict sequence with the package's default starts. Zero effect estimates Type I error; nonzero effect estimates conditional rejection power. Overall rejection, Monte Carlo standard error, and CFI/RMSEA changes are reported. Metric violations change one loading while holding the residual variance fixed; scalar violations change an intercept or thresholds; continuous strict violations multiply the residual variance by exp(effect). Ordinal strict violations are not implemented, but H0 remains available. No automatic partial-invariance comparisons or more than two groups.
- Second order: an anchored ESEM-within-CFA extension with a priori anchors and free cross-loadings on other items, not simultaneous hierarchical exploratory rotation. One higher-order factor H, independent first-order disturbances, positive gamma loadings between zero and one. Phi is derived from gamma. The first anchor of each domain has zero cross-loadings and fixes the factor scale. Estimation uses `lavaan::sem`, ML/MLR or WLSMV, and `standardizedSolution`. Metrics include standardized first- and second-order loadings. With three first-order factors, the higher-order covariance structure may be just-identified; prefer four or more to test restrictions.
- Browser tabs may be suspended and storage may be limited. Explicit multicore parallelization, immediate interruption within a fit, adaptive N search, missing data, multilevel models, and structural regression paths are not implemented.

## Dynamic compatibility (v0.2.2)

The engine does not impose fixed bifactory or lavaan versions. Installation attempts jsonlite, lavaan and bifactory separately; second-order models require only jsonlite and lavaan. The engine test lists the R platform, installed versions, and API availability by model and indicator type. Each run checks compatibility again. Arguments affecting the estimand or diagnostics must exist explicitly. API availability does not establish numerical equivalence to the reference package; no silent substitution of CFA or disabling of corrections is allowed. Incompatibility blocks only the corresponding model. The log identifies missing dependencies or arguments. Version 0.6.2 remains the validation reference.

## English release

The nine pages, guide, methodology, application-generated messages, chart labels, CSV headings, and R engine diagnostics are translated. The four model families and dynamic API checks are retained, with revised recovery metrics and reference calibration. Underlying package messages may depend on the R/package locale. Projects use origin-local IndexedDB. For earlier installations, export existing configurations and results before updating; use the original version to interpret old results. The new session schema is version 2. Old checkpoints cannot be resumed; use their configuration only and rerun. New criteria default to the values in the interface. A checkpoint containing completed results can resume only when its environment identification matches exactly. If it does not match, start a new session from the exported configuration. CSV, JSON session, precision JSON and R script exports record the environment when available. R scripts export the executed configuration when a completed or partial session exists, otherwise the current unexecuted design. JSON precision export includes reference and per-target summaries.

## Developer

The [About the Developer](developer.html) page presents Victor Linking Magalhães Campos (CRP 04/57522), his academic and clinical background, teaching experience, and research interests. It is accessible from the main navigation, home page, and footer of all nine pages.

- Personal website: https://msha.ke/psi.campos/
- Lattes CV: https://busca-cv-lattes.cnpq.br/curriculo/3056093931907586
- ORCID: https://orcid.org/0000-0002-1162-3137

## License

Copyright © 2026 Victor Linking Magalhães Campos. ESEMpower is offered under AGPL-3.0-only. See LICENSE and [License & citation](license.html). The bifactory package is distributed under AGPL-3 (manual 0.6.2): https://github.com/leondebeer/bifactory. R dependencies are loaded at runtime. JSZip 3.10.1 is bundled under MIT with JSZip-LICENSE.md. Review the proposed license before publishing; scholarly citation is requested, not an extra license restriction.


## Scientific safeguards in 0.3.0

- Full-rank Lambda checked in the interface (reorthogonalized Gram–Schmidt) and authoritatively in R (SVD, relative tolerance 1e-8). Positive definite Phi, conditioning and positive residual variances. The B-ESEM default general loading varies within domain (80–120% of its mean) to avoid proportional columns. Full rank is not sufficient for identification.
- Continuous ESEM/B-ESEM population orientation is estimated twice from artificial observations with exactly the specified covariance, using ML and the same rotation objective as the ML/MLR analysis. The reference must reproduce the known off-diagonal covariance and be stable across two starts (absolute tolerance 0.005). Signed permutation alignment is retained, preserving G. This is an estimation-based numerical reference, not a proof of a unique rotation. 
- SE matching checks standardized estimates and labels; the native post-estimation check supplements residual/correlation diagnostics. Ordinal B-ESEM checks the joint WLSMV exploratory fit directly. Higher-order parameter covariance is screened for conditioning. Robust nested comparisons come from the package and must have increasing df.
- Relative bias and nonzero power exclude near-zero reference loadings (configurable cutoff); absolute bias is used for these targets, and RMSE/absolute bias are reported. The test alpha and coverage confidence level are separate. Wilson marginal 95% Monte Carlo intervals and approximate mean-bias uncertainty screen candidate N; SE bias/congruence remain point criteria. Results are conditional on available fits and SEs; a missing diagnostic prevents an automatic recommendation.
- Independent confirmation creates a new seed, uses at least 1,000 replications, tests the candidate and its next lower evaluated N, and exports the preceding session. All scenarios must finish before proposing a candidate. There is no guarantee of monotonicity or globally minimal N.
- Record installed package versions, R platform, RNG settings, webR release, package repository and SHA-256 of the R engine. Resume requires matching environment and reference. R export rejects unsuccessful HTTP or mismatched engine source. The code and reference are not a certified binary environment.
- Native R tests and a separate validation protocol are included (`tests/scientific.R`, `VALIDATION.md`). Run `node tests/metrics.mjs` for front-end statistical regression tests. See tests/ordinal-pairs.csv for numerical spot checks. No parallel pool or adaptive search is claimed.
