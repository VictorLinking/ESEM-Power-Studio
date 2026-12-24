# Test API-gating logic without depending on actual installed packages.
# Execute from repository root: Rscript tests/compatibility.R
source('R/engine.R',local=TRUE)
mock <- new.env(parent=environment(compatibility))
mock$available <- c('jsonlite','lavaan','bifactory')
mock$requireNamespace <- function(package,quietly=TRUE) package %in% mock$available
mock$funs <- list(
  sem=function(...)NULL, lavInspect=function(...)NULL,
  standardizedSolution=function(...)NULL,fitMeasures=function(...)NULL,
  esem=function(data,nfactors,rotation,target,estimator,factor_names,rotation_args,heywood_fix,...)NULL,
  std_loadings=function(x,digits)NULL,factor_correlations=function(x,digits)NULL,
  parameters=function(x,digits)NULL,lavaan_fit=function(x)NULL,
  make_target=function(keys,item_names)NULL
)
mock$getNamespaceExports <- function(pkg) names(mock$funs)
mock$getExportedValue <- function(pkg,fn) mock$funs[[fn]]
f <- compatibility; environment(f) <- mock
stopifnot(f('esem','continuous','target')$ok)
stopifnot(!f('esem','ordinal','target')$ok)
stopifnot(!f('invariance','continuous','target')$ok)
stopifnot(!f('besem','continuous','target')$ok)
mock$funs$make_target <- NULL
stopifnot(!f('esem','continuous','target')$ok, f('esem','continuous','geomin')$ok)
mock$funs$esem <- function(data,nfactors,rotation,target,estimator,factor_names,rotation_args,...)NULL
stopifnot(!f('esem','continuous','geomin')$ok)
mock$available <- c('jsonlite','lavaan')
stopifnot(f('second','continuous','anchored')$ok, f('second','ordinal','anchored')$ok)
stopifnot(!f('esem','continuous','geomin')$ok)
mock$available <- 'jsonlite'
stopifnot(!f('second','continuous','anchored')$ok)
cat('API gating checks passed (mock packages; not numerical validation).\n')
