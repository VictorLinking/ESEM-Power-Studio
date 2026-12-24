# Paired Gaussian recovery pilot. Usage Rscript tests/ordinal-reference.R esem 2 2500
# Numerical orientation is held fixed within each method. No decision threshold.
args <- commandArgs(TRUE)
model <- if(length(args))args[1] else "esem"
B <- if(length(args)>1)as.integer(args[2]) else 2L
N <- if(length(args)>2)as.integer(args[3]) else 2500L
stopifnot(model %in% c("esem","besem"), B>=1,B<=5000,N>=100,N<=10000)
d <- jsonlite::fromJSON(paste0("benchmarks/",model,".json"))
d$seedScheme <- "spread1"
d$seed <- 89341L
runs<-lapply(c(FALSE,TRUE),function(native){
  e<-new.env()
  sys.source(if(native)"R/native-ordinal.R" else "R/engine.R",e)
  if(native)d$ordinalEngine<-"bifactory"
  cfg<-e$configure(jsonlite::toJSON(d,auto_unbox=TRUE,digits=NA))
  a<-lapply(seq_len(B),function(i)e$replicate_one(cfg,N,i))
  ok<-vapply(a,function(x)isTRUE(x$valid),logical(1))
  cat(if(native)"Native" else "Direct", "valid",sum(ok),"attempts",B,"N",N,"\n")
  for(x in a[!ok])cat(x$message,"\n")
  if(any(ok)){
    est<-do.call(rbind,lapply(a[ok],function(x)x$est))
    se<-do.call(rbind,lapply(a[ok],function(x)x$se))
    err<-sweep(est,2,cfg$reference_info$truth,"-")
    print(data.frame(index=seq_len(ncol(est)),bias=colMeans(err),meanSE=colMeans(se),
          empiricalSD=apply(est,2,sd),coverage=colMeans(abs(err)<=qnorm(.975)*se)))
  }
  a
})
for(i in seq_len(B)){
 x<-runs[[1]][[i]]; y<-runs[[2]][[i]]
 if(x$valid&&y$valid)cat("Pair",i,"max loading and SE gaps",max(abs(x$est-y$est)),max(abs(x$se-y$se)),"\n")
}
