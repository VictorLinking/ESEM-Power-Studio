# Independent numerical rotation of the specified latent common covariance.
# This compares orientations, not sampling distributions or WLSMV inference.
source('R/engine.R')
for(model in c('esem','besem')){
  d<-jsonlite::fromJSON(paste0('benchmarks/',model,'.json'))
  b<-model=='besem'
  for(rot in if(b)'targetT' else c('target','oblimin','geomin')){
    d$rotation<-rot
    cfg<-configure(jsonlite::toJSON(d,auto_unbox=TRUE,digits=NA))
    A<-cfg$L%*%t(chol(cfg$Phi))
    T<-matrix(0,nrow(A),ncol(A))
    T[cbind(seq_len(nrow(T)),cfg$primary+as.integer(b))]<-NA_real_
    if(b)T[,1]<-NA_real_
    set.seed(25173)
    fit<-switch(rot,
      targetT=GPArotation::targetT(A,Target=T,eps=1e-8,maxit=10000),
      target=GPArotation::targetQ(A,Target=T,eps=1e-8,maxit=10000),
      geomin=GPArotation::geominQ(A,delta=.001,eps=1e-8,maxit=10000),
      oblimin=GPArotation::oblimin(A,gam=0,eps=1e-8,maxit=10000))
    ph<-if(b)diag(ncol(A)) else fit$Phi
    y<-align(unclass(fit$loadings),A,cfg$reference,ph,b)
    err<-max(abs(y$est%*%y$phi%*%t(y$est)-tcrossprod(A)))
    stopifnot(err<1e-6,all(is.finite(y$est)))
    cat(model,rot,'maximum aligned loading gap',max(abs(y$est-cfg$reference)),'covariance residual',err,'\n')
  }
}
