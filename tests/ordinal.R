# Rscript tests/ordinal.R [attempts] [model] [item count per domain]
source('R/engine.R')
a <- commandArgs(TRUE)
B <- if(length(a)) as.integer(a[1]) else 3L
m <- if(length(a)>1) a[2] else 'second'
p <- if(length(a)>2) as.integer(a[3]) else 4L
k <- if(m=='second')4L else 3L
idx <- rep(seq_len(k),each=p)
L <- matrix(.10,p*k,k); L[cbind(seq_along(idx),idx)] <- .65
Phi <- diag(.7,k)+.3
if(m=='besem'){L<-cbind(rep(seq(.36,.54,length.out=p),k),L);Phi<-diag(k+1)}
if(m=='second'){
 for(j in seq_len(k)) L[which(idx==j)[1],-j]<-0
 Phi<-diag(.51,k)+.49
}
param<-list(model=m,type='ordinal',estimator='WLSMV',rotation=switch(m,besem='targetT',second='anchored',invariance='target','geomin'),k=k,L=L,Phi=Phi,primary=idx,probs=c(.1,.2,.4,.2,.1),dist='normal',seed=8731,starts=20,ratio=.5,level='weak',violItem=1,effect=0,gamma=rep(.7,k))
config<-configure(jsonlite::toJSON(param,digits=NA,auto_unbox=TRUE))
if(m %in% c('esem','besem'))stopifnot(config$reference_info$gap<=.005,config$reference_info$covarianceError<=1e-4,config$reference_info$eligible)
set_rep_seed(config,50000,101)
d<-generate_data(config,50000)
err<-max(abs(vapply(d,function(z)as.numeric(prop.table(table(z))),numeric(5))-param$probs))
stopifnot(err<.015)
cat('Max marginal error',err,'\n')
for(n in c(500,1500)){
 z<-lapply(seq_len(B),function(i)replicate_one(config,n,i))
 ok<-vapply(z,function(v)isTRUE(v$valid),logical(1))
 cat(m,n,'valid',sum(ok),'of',B,'\n')
 if(any(!ok))print(table(vapply(z[!ok],function(v)v$message,'')))
 if(any(ok)&&m!='invariance'){
  est<-do.call(rbind,lapply(z[ok],function(x)x$est))
  stopifnot(ncol(est)==length(config$reference_info$truth))
  cat('Mean absolute loading error per attempt',mean(abs(sweep(est,2,config$reference_info$truth))), '\n')
  if(m=='second')cat('Mean higher-order loading',mean(est[,ncol(est)-k+1:k]),'\n')
 }else if(any(ok)) print(vapply(z[ok],function(v)v$pvalue,numeric(1)))
}
