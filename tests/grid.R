# Rscript tests/grid.R [replications] [model or all] [output directory]
source('R/engine.R')
args<-commandArgs(TRUE)
B<-if(length(args))as.integer(args[1]) else 2L
models<-if(length(args)>1&&args[2]!='all')args[2] else c('second','esem','besem','invariance')
dest<-if(length(args)>2)args[3] else tempfile('grid-')
stopifnot(B>0,B<=5000,all(models%in%c('esem','second','besem','invariance')),dir.create(dest))
cat('Results in',dest,'\n')
writeLines(package_versions(),file.path(dest,'environment.txt'))
for(m in models)for(type in c('ordinal','continuous'))for(seed in c(2026,8731))for(effect in if(m=='invariance')c(0,.15) else 0){
 c<-jsonlite::fromJSON(paste0('benchmarks/',m,'.json'))
 c$type<-type;c$estimator<-if(type=='ordinal')'WLSMV' else 'MLR'
 c$seed<-seed;c$reps<-B
 if(m=='invariance')c$effect<-effect
 cfg<-configure(jsonlite::toJSON(c,digits=NA,auto_unbox=TRUE))
 for(n in cfg$sizes){
 z<-lapply(seq_len(B),function(i)replicate_one(cfg,n,i))
 ok<-vapply(z,function(x)isTRUE(x$valid),logical(1))
 cat(m,type,seed,effect,n,sum(ok),'/',B,'valid\n')
 file<-file.path(dest,paste(m,type,seed,effect,n,sep='-'))
 saveRDS(list(design=c,n=n,reference=cfg$reference_info,attempts=z),paste0(file,'.rds'))
 if(!any(ok))next
 if(m=='invariance'){
 p<-vapply(z[ok],function(x)x$pvalue,0)
 tab<-data.frame(valid=sum(ok),attempts=B,rejection=mean(p<c$criteria$alpha),mcse=sd(as.numeric(p<c$criteria$alpha))/sqrt(length(p)))
 }else{
 est<-do.call(rbind,lapply(z[ok],'[[','est'));se<-do.call(rbind,lapply(z[ok],'[[','se'))
 truth<-cfg$reference_info$truth;stopifnot(ncol(est)==length(truth))
 e<-sweep(est,2,truth);se[!is.finite(se)|se<=0]<-NA
 sdEmp<-apply(est,2,sd)
 tab<-data.frame(index=seq_along(truth),truth,valid=sum(ok),attempts=B,bias=colMeans(e),rmse=sqrt(colMeans(e^2)),sdEmp,meanSE=colMeans(se,na.rm=TRUE),paired=colSums(!is.na(se)),coverage=colMeans(abs(e)<=qnorm(.975)*se,na.rm=TRUE))
 }
 write.csv(tab,paste0(file,'.csv'),row.names=FALSE)
 }
}
