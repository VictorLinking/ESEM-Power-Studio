# Diagnostic only. Run from the website root with Rscript tests/sensitivity.R
source('R/engine.R')
c<-jsonlite::fromJSON('benchmarks/besem.json')
cfg<-configure(jsonlite::toJSON(c,auto_unbox=TRUE,digits=NA))
# Change only sample-fit settings in a local copy of the function.
baseFit<-ordinal_exploratory
for(method in c('delta','bordered'))for(tight in c(FALSE,TRUE)){
 ordinal_exploratory<-baseFit
 environment(ordinal_exploratory)<-local({
  do.call<-function(what,args,...){
   args$rotation.se<-method
   if(tight)args$control<-list(rel.tol=1e-12,x.tol=1e-10)
   base::do.call(what,args,...)
  }
  environment()
 })
 x<-replicate_one(cfg,2500,1)
 cat(method,tight,x$valid,x$est[9],x$se[9],x$rotationResidual,x$message,'\n')
}
ordinal_exploratory<-baseFit
c<-jsonlite::fromJSON('benchmarks/invariance.json')
ix<-which(seq_len(nrow(c$L))%%5!=0)
c$L<-c$L[ix,];c$primary<-c$primary[ix]
cfg<-configure(jsonlite::toJSON(c,auto_unbox=TRUE,digits=NA))
set_rep_seed(cfg,800,1)
a<-generate_group(cfg,400);b<-generate_group(cfg,400,TRUE)
a$grp<-'A';b$grp<-'B';d<-rbind(a,b)
spec<-do.call(bifactory::specify_model,c(cfg$keys,list(data=d,group='grp',ordered=TRUE,estimator='WLSMV',missing='listwise')))
inv<-bifactory::esem_invariance(spec,model='esem',through='strict',cores=1L,verbose=FALSE,rotation.se='bordered')
fs<-lapply(inv$models[c('configural','weak')],bifactory::lavaan_fit)
stopifnot(all(vapply(fs,native_ok,logical(1))))
print(inv$lrt$weak)
for(f in fs){
 print(f@Options[c('parameterization','group.equal','rotation','rotation.se')])
 J<-f@Model@con.jac
 cat('Constraint Jacobian rows',nrow(J),'rank',if(length(J))qr(J)$rank else 0,'\n')
}
plain<-lapply(fs,function(f){
 opt<-as.list(f@call)[-1];opt$rotation<-'none';opt$rotation.args<-opt$rotation.se<-NULL
 fit<-do.call(lavaan::lavaan,opt)
 stopifnot(native_ok(fit))
 print(rbind(lavaan::fitMeasures(f,c('chisq','df')),lavaan::fitMeasures(fit,c('chisq','df'))))
 fit
})
print(lavaan::lavTestLRT(plain[[1]],plain[[2]]))
