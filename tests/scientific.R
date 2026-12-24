# Execute in native R from repository root. These are regression checks, not validation.
source('R/engine.R')
L<-matrix(.1,15,3); primary<-rep(1:3,each=5); L[cbind(1:15,primary)]<-.65
Phi<-matrix(.3,3,3)+diag(.7,3)
stopifnot(inherits(try(check_rank(matrix(.2,9,3)),silent=TRUE),'try-error'))
stopifnot(inherits(try(check_rank(cbind(.45,L)),silent=TRUE),'try-error'))
stopifnot(length(check_rank(cbind(rep(seq(.36,.54,length.out=5),3),L)))==4)
for (type in c('continuous','ordinal')) {
 cfg<-list(model='esem',type=type,L=L,Phi=Phi,theta=1-diag(L%*%Phi%*%t(L)),names=paste0('x',1:15),dist='normal',probs=rep(.2,5),seed=2026)
 d<-exact_cov_data(cfg); S<-L%*%Phi%*%t(L)+diag(cfg$theta)
 stopifnot(max(abs(cov(d)-S))<1e-8)
 set_rep_seed(cfg,300,17); a<-generate_data(cfg,300)
 set_rep_seed(cfg,300,18); invisible(generate_data(cfg,300))
 set_rep_seed(cfg,300,17); b<-generate_data(cfg,300)
 stopifnot(identical(a,b))
 if(type=='ordinal')stopifnot(all(vapply(a,is.ordered,logical(1))),all(vapply(a,nlevels,integer(1))==5L))
}
se<-matrix(.02,15,3); idx<-c(3,1,2); signs<-c(-1,1,-1)
a<-align(sweep(L[,idx],2,signs,'*'),se[,idx],L,Phi[idx,idx]*outer(signs,signs),FALSE)
stopifnot(max(abs(a$est-L))<1e-10,max(abs(a$phi-Phi))<1e-10)
if(requireNamespace('bifactory',quietly=TRUE)&&requireNamespace('jsonlite',quietly=TRUE)&&compatibility('esem','continuous','target')$ok) {
 cfg<-configure(jsonlite::toJSON(list(model='esem',type='continuous',rotation='target',k=3,L=L,Phi=Phi,primary=primary,dist='normal',estimator='MLR',probs=rep(.2,5),seed=2026,starts=10),auto_unbox=TRUE))
 stopifnot(isTRUE(cfg$reference_info$eligible),length(cfg$reference_info$truth)==length(L))
 a<-replicate_one(cfg,400,1); b<-replicate_one(cfg,400,1)
 stopifnot(isTRUE(a$valid),isTRUE(all.equal(a,b)))
} else message('Package-dependent calibration test skipped: install compatible packages.')
cat('Scientific regression checks completed. Larger benchmarks still required.\n')
