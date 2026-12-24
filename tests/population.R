# Independent threshold and bivariate normal probability check for Gaussian responses.
# Integrate the conditional normal density, then recover one latent correlation.
source("R/engine.R")
L <- matrix(.1,12,3)
L[cbind(1:12,rep(1:3,each=4))]<-.65
Phi <- diag(.7,3)+.3
S<-L%*%Phi%*%t(L)
cfg<-list(model='esem',L=L,Phi=Phi,theta=1-diag(S),names=paste0("x",1:12),type="ordinal",dist="normal",probs=c(.10,.20,.40,.20,.10),seed=8731)
set_rep_seed(cfg,50000,1)
d<-generate_data(cfg,50000)
cuts<-qnorm(c(.10,.30,.70,.90))
cdf<-function(a,b,r)integrate(function(x)dnorm(x)*pnorm((b-r*x)/sqrt(1-r^2)),-Inf,a,rel.tol=1e-10)$value
for(j in c(2,5)){
 rho<-S[1,j]
 empirical<-mean(as.integer(d[[1]])<=2 & as.integer(d[[j]])<=3)
 theoretical<-cdf(cuts[2],cuts[3],rho)
 recovered<-uniroot(function(r)cdf(cuts[2],cuts[3],r)-theoretical,c(-.999,.999),tol=1e-10)$root
 print(c(rho=rho,expected=theoretical,observed=empirical,recovered=recovered))
 stopifnot(abs(empirical-theoretical)<.01,abs(recovered-rho)<1e-7)
}
