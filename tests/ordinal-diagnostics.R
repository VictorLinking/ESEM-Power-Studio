# Run at site root. Checks both generator implementations, not inferential validity.
for(path in c("R/engine.R","R/native-ordinal.R")){
  source(path)
  d <- jsonlite::fromJSON("benchmarks/second.json")
  d$seedScheme <- "spread1"
  d$itemProbs <- rep(list(c(.2,.3,.5)),nrow(d$L))
  d$itemProbs[[1]] <- c(.3,.7)
  d$pairDiagnostics <- TRUE
  configure_design <- function() configure(jsonlite::toJSON(d,auto_unbox=TRUE,digits=NA))
  z <- configure_design()
  stopifnot(length(z$reference_info$cuts)==2*nrow(d$L)-1)
  set_rep_seed(z,1000,2)
  a <- generate_data(z,1000)
  z$seed <- z$seed+1
  set_rep_seed(z,1000,1)
  b <- generate_data(z,1000)
  stopifnot(!identical(a,b),nlevels(a[[1]])==2L,nlevels(a[[2]])==3L)
  d$itemProbs[[1]] <- c(.000000000001,.999999999999)
  x <- replicate_one(configure_design(),1000,1)
  stopifnot(!x$valid,is.na(x$conv),x$failure=="empty category",x$ordinal$cells>0)
  d$itemProbs[[1]] <- c(.1,.1)
  stopifnot(inherits(try(configure_design(),silent=TRUE),"try-error"))
  cat(path,"passed\n")
}
