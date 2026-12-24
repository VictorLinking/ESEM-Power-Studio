# Execute from repository root: Rscript tests/smoke.R
source('R/engine.R')
print(check_packages())
for(model in c('esem','besem')) for(type in c('continuous','ordinal')) {
 k<-3L; primary<-rep(1:3,each=5); L<-matrix(.1,15,3); L[cbind(1:15,primary)]<-.65
 if(model=='besem') L<-cbind(rep(seq(.36,.54,length.out=5),3),L)
 Phi<-if(model=='besem') diag(4) else matrix(.3,3,3)+diag(.7,3)
 config<-configure(jsonlite::toJSON(list(model=model,k=k,L=L,Phi=Phi,primary=primary,type=type,estimator=if(type=='ordinal')'WLSMV' else 'MLR',rotation=if(model=='besem')'targetT' else 'target',dist='normal',probs=rep(.2,5),seed=2026,starts=10),auto_unbox=TRUE))
 a<-replicate_one(config,500,1); b<-replicate_one(config,500,1)
 cat('\n',model,type,'\n'); print(a)
 stopifnot(isTRUE(a$valid),length(a$est)==length(L),isTRUE(all.equal(a,b)))
 if(!(model=='besem' && type=='ordinal')) stopifnot(isTRUE(a$conv))
 if(!all(is.finite(a$se))) warning('SEs unavailable: check estimation route')
}
cat('\nSmoke test completed; this does not constitute scientific validation.\n')
# New modules: one deterministic replication each. Run in native R first.
for(type in c('continuous','ordinal')) for(model in c('invariance','second')) {
 k<-4L; primary<-rep(seq_len(k),each=5); L<-matrix(.1,20,k); L[cbind(1:20,primary)]<-.65
 gamma<-rep(.7,k); Phi<-matrix(.3,k,k)+diag(.7,k)
 if(model=='second') {for(j in seq_len(k)){i<-which(primary==j)[1];L[i,]<-0;L[i,j]<-.65};Phi<-tcrossprod(gamma);diag(Phi)<-1}
 cfg<-configure(jsonlite::toJSON(list(model=model,k=k,L=L,Phi=Phi,primary=primary,type=type,estimator=if(type=='ordinal')'WLSMV' else 'MLR',rotation=if(model=='second')'anchored' else 'target',dist='normal',probs=rep(.2,5),seed=2026,starts=10,ratio=.5,level='weak',violItem=1,effect=.15,gamma=gamma),auto_unbox=TRUE))
 a<-replicate_one(cfg,1000,1);print(list(model=model,type=type,result=a));stopifnot(isTRUE(a$conv),isTRUE(a$valid))
 if(model=='invariance')stopifnot(is.finite(a$pvalue),a$pvalue>=0,a$pvalue<=1) else stopifnot(length(a$est)==length(L)+k,all(is.finite(a$se)))
}
