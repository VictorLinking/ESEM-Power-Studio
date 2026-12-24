source('R/engine.R')
c<-jsonlite::fromJSON('benchmarks/invariance.json')
c$probs<-c(.5,.5)
msg<-tryCatch({configure(jsonlite::toJSON(c,auto_unbox=TRUE));''},error=function(e)conditionMessage(e))
stopifnot(grepl('at least three categories',msg,fixed=TRUE))
c$probs<-rep(.2,5);c$level<-'strict'
msg<-tryCatch({configure(jsonlite::toJSON(c,auto_unbox=TRUE));''},error=function(e)conditionMessage(e))
stopifnot(grepl('Ordinal strict violation',msg,fixed=TRUE))
c$level<-'weak'
stopifnot(identical(configure(jsonlite::toJSON(c,auto_unbox=TRUE))$reference_info$eligible,TRUE))
cat('Ordinal restrictions and conditional eligibility passed.\n')
