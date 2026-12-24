# Independent recalculation for a Validation audit JSON (browser targets)
# Rscript tests/recovery.R browser.esempower audit.json
args<-commandArgs(TRUE)
stopifnot(length(args)==2)
read<-function(p)jsonlite::fromJSON(p,simplifyVector=FALSE)
s<-read(args[1])$s
audit<-read(args[2])
stopifnot(identical(s$engineHash,audit$engineHash),identical(s$c,audit$design),length(s$raw)==length(audit$groups))
near<-function(a,b)stopifnot(isTRUE(all.equal(as.numeric(a),as.numeric(b),tolerance=1e-8,scale=1)))
checked<-0
for(i in seq_along(s$raw)){
 a<-Filter(function(x)isTRUE(x$valid),s$raw[[i]])
 report<-audit$groups[[i]]
 near(length(a),report$stats$valid)
 if(s$c$model=='invariance'){
  if(length(a))near(mean(vapply(a,function(x)x$pvalue,0)<s$c$criteria$alpha),report$stats[[if(s$c$effect==0)'typeI' else 'power']])
  next
 }
 stopifnot(length(report$metrics)==length(s$target))
 for(k in seq_along(s$target)){
  m<-report$metrics[[k]]
  j<-s$target[[k]]+1L
  near(j,m$index)
  rows<-Filter(function(x)isTRUE(is.finite(x$est[[j]]))&&isTRUE(is.finite(x$se[[j]]))&&x$se[[j]]>0,a)
  near(length(rows),m$pairs)
  if(!length(rows))next
  e<-vapply(rows,function(x)x$est[[j]],0);se<-vapply(rows,function(x)x$se[[j]],0)
  err<-e-s$reference$truth[[j]]
  near(mean(err),m$bias);near(sqrt(mean(err^2)),m$RMSE)
  near(mean(abs(err)<=qnorm(.5+s$c$criteria$ciLevel/200)*se),m$coverage)
  if(!is.null(m$power))near(mean(abs(e/se)>=qnorm(1-s$c$criteria$alpha/2)),m$power)
  if(length(e)>1&&sd(e)>0)near(mean(se)/sd(e)-1,m$SEbias)
  if(!is.null(m$SEbiasMCSE)){
    v<-vapply(seq_along(e),function(j)mean(se[-j])/sd(e[-j])-1,0)
    near(sqrt((length(v)-1)/length(v)*sum((v-mean(v))^2)),m$SEbiasMCSE)
  }
  checked<-checked+1L
 }
}
cat('Attempt counts and applicable rates verified. Matched parameter rows checked',checked,'\n')
