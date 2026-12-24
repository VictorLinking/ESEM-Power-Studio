# Run from any folder with jsonlite installed:
# Rscript tests/compare.R project.esempower esempower-results.json
args <- commandArgs(trailingOnly=TRUE)
stopifnot(length(args)==2)
read <- function(f) jsonlite::fromJSON(f,simplifyVector=FALSE)
s <- read(args[1])$s
x <- read(args[2])
cmp <- function(a,b) isTRUE(all.equal(a,b,tolerance=0,check.attributes=FALSE))
stopifnot(identical(s$engineHash,x$engineHash),cmp(s$c,jsonlite::fromJSON(x$configJSON,simplifyVector=FALSE)))
vec <- function(a) vapply(a,function(z)if(is.null(z))NA_real_ else as.numeric(z),numeric(1))
gap <- function(a,b){
 a<-vec(a); b<-vec(b)
 stopifnot(length(a)==length(b),identical(is.na(a),is.na(b)))
 if(!any(is.finite(a)))return(NA_real_)
 max(abs(a-b),na.rm=TRUE)
}
cat("Max reference difference",gap(s$reference$truth,x$reference$truth),"\n")
stopifnot(length(s$rows)==length(x$results))
if(is.null(s$raw))stop("Enable individual replication storage before running this check")
for(i in seq_along(s$rows)){
 a<-s$raw[[i]]; b<-x$results[[i]]$replications
 stopifnot(s$rows[[i]]$n==x$results[[i]]$n,length(a)==s$rows[[i]]$done,length(a)<=length(b))
 for(r in seq_along(a)){
  stopifnot(identical(a[[r]]$valid,b[[r]]$valid),identical(a[[r]]$conv,b[[r]]$conv))
  cat("N",s$rows[[i]]$n,"attempt",r,"valid",a[[r]]$valid,"\n")
  if(isTRUE(a[[r]]$valid))print(sapply(c("est","se","fit","pvalue"),function(k)gap(a[[r]][[k]],b[[r]][[k]])))
 }
}
