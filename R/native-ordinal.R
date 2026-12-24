# Copyright (C) 2026 Victor Linking Magalhães Campos. SPDX-License-Identifier: AGPL-3.0-only
# ESEMpower v0.12.0 — experimental engine, API-based compatibility.
# Population loadings refer to standardized continuous latent responses.
package_versions <- function() {
  pkgs <- sort(unique(rownames(utils::installed.packages())))
  versions <- vapply(pkgs,function(p) as.character(utils::packageVersion(p)),character(1))
  paste('ESEMpower 0.12.0',R.version.string,R.version$platform,
        paste(RNGkind(),collapse='/'), paste(extSoftVersion(),collapse='/'),
        paste(names(versions),versions,sep='=',collapse=' | '),sep=' | ')
}
# Require explicit arguments for options that affect the estimand/diagnostics.
# Merely accepting ... is not evidence that an older wrapper implements them.
compatibility <- function(model, type='continuous', rotation='target') {
  issues <- character()
  need <- function(pkg,fn=NULL,args=character()) {
    if(!requireNamespace(pkg,quietly=TRUE)) {
      issues <<- c(issues,paste('Package missing or cannot be loaded:',pkg)); return(invisible(NULL))
    }
    if(is.null(fn)) return(invisible(NULL))
    if(!fn %in% getNamespaceExports(pkg)) {
      issues <<- c(issues,paste0(pkg,'::',fn,'() not exported')); return(invisible(NULL))
    }
    f <- getExportedValue(pkg,fn)
    if(!is.function(f)) {issues <<- c(issues,paste0(pkg,'::',fn,' is not a function'));return(invisible(NULL))}
    absent <- setdiff(args,names(formals(f)))
    if(length(absent)) issues <<- c(issues,paste0(pkg,'::',fn,'() missing explicit arguments: ',paste(absent,collapse=', ')))
    invisible(NULL)
  }
  need('jsonlite'); need('lavaan')
  if(!model %in% c('esem','besem','invariance','second') || !type %in% c('continuous','ordinal')) {
    return(list(ok=FALSE,issues='Unknown model or indicator type'))
  }
  if(model=='second') {
    need('lavaan','sem'); need('lavaan','lavInspect'); need('lavaan','standardizedSolution'); need('lavaan','fitMeasures')
  } else if(type=='ordinal' && model %in% c('esem','besem')) {
    for(fn in c('cfa','lavInspect','standardizedSolution','fitMeasures')) need('lavaan',fn)
  } else if(model=='invariance') {
    # Do not silently fall back to a different identification scheme or parallel process.
    need('bifactory','specify_model',c('data','group','ordered','estimator','missing'))
    need('bifactory','esem_invariance',c('spec','model','through','cores','verbose'))
    need('bifactory','lavaan_fit'); need('lavaan','lavInspect'); need('lavaan','fitMeasures')
  } else {
    if(model=='esem' && type=='continuous') need('bifactory','esem',c('data','nfactors','rotation','target','estimator','factor_names','rotation_args','heywood_fix'))
    if(model=='besem' && type=='continuous') need('bifactory','besem',c('data','specific_factors','estimator','n_starts'))
    if(model=='esem' && rotation=='target') need('bifactory','make_target',c('item_names'))
    need('bifactory','std_loadings',c('digits')); need('bifactory','factor_correlations',c('digits'))
    need('bifactory','parameters',c('digits'))
    if(!(model=='besem' && type=='ordinal')) {need('bifactory','lavaan_fit'); need('lavaan','lavInspect')}
    need('lavaan','fitMeasures')
  }
  list(ok=!length(issues),issues=unique(issues))
}
check_packages <- function(model=NULL,type='continuous',rotation='target') {
  if(!is.null(model)) {
    c <- compatibility(model,type,rotation)
    if(!c$ok) stop('Incompatible model type: ',paste(c$issues,collapse='; '),call.=FALSE)
  } else if(!requireNamespace('jsonlite',quietly=TRUE)) stop('Missing package: jsonlite')
  package_versions()
}
capability_report <- function() {
  modes <- expand.grid(model=c('esem','besem','invariance','second'),type=c('continuous','ordinal'),stringsAsFactors=FALSE)
  lines <- vapply(seq_len(nrow(modes)),function(i) {
    m <- modes$model[i]; t <- modes$type[i]; a <- compatibility(m,t,'target')
    # ESEM Geomin/Oblimin do not require make_target; report that separately.
    if(m=='esem' && !a$ok) {
      b <- compatibility(m,t,'geomin')
      if(b$ok) return(paste(m,t,': API available for Geomin/Oblimin; Target:',paste(a$issues,collapse='; ')))
    }
    paste(m,t,':',if(a$ok)'API available (estimation not tested)' else paste(a$issues,collapse='; '))
  },character(1))
  paste(lines,collapse='\n')
}
configure <- function(json) {
  cfg <- jsonlite::fromJSON(json)
  check_packages(cfg$model,cfg$type,cfg$rotation)
  if(!is.null(cfg$seedScheme) && !identical(cfg$seedScheme,'spread1'))stop('Invalid seed scheme')
  if(!is.null(cfg$itemProbs)){
    z <- cfg$itemProbs
    if(is.matrix(z)) z <- lapply(seq_len(nrow(z)),function(i) z[i,])
    lo <- if(cfg$model=='invariance')3 else 2
    if(cfg$type!='ordinal'||!is.list(z)||length(z)!=nrow(cfg$L)||
       !all(vapply(z,function(v)is.numeric(v)&&length(v)>=lo&&length(v)<=7&&all(is.finite(v)&v>0)&&abs(sum(v)-1)<=1e-8,logical(1))))stop('Invalid item proportions')
    cfg$itemProbs <- z
  }
  cfg$L <- as.matrix(cfg$L); cfg$Phi <- as.matrix(cfg$Phi)
  q <- ncol(cfg$L); p <- nrow(cfg$L)
  if(q != cfg$k + as.integer(cfg$model=='besem') || !identical(dim(cfg$Phi),c(q,q)) || length(cfg$primary)!=p || any(!cfg$primary %in% seq_len(cfg$k))) stop('Invalid population dimensions or domains')
  if(!cfg$dist %in% c('normal','t5','skew')) stop('Invalid innovation distribution')
  if(cfg$type=='ordinal' && (length(cfg$probs)<2 || length(cfg$probs)>7 || any(!is.finite(cfg$probs) | cfg$probs<=0) || abs(sum(cfg$probs)-1)>1e-8)) stop('Invalid ordinal probabilities')
  if(cfg$type=='continuous' && !cfg$estimator %in% c('ML','MLR') || cfg$type=='ordinal' && cfg$estimator!='WLSMV') stop('Invalid estimator for indicator type')
  if(!is.null(cfg$reps) && (!is.finite(cfg$reps) || cfg$reps<1 || cfg$reps>5000 || cfg$reps!=floor(cfg$reps))) stop('Invalid replication count')
  if(!is.null(cfg$sizes) && (!length(cfg$sizes) || length(cfg$sizes)>25 || any(!is.finite(cfg$sizes) | cfg$sizes<20 | cfg$sizes>10000 | cfg$sizes!=floor(cfg$sizes)))) stop('Invalid candidate sample sizes')
  if(length(cfg$seed)!=1L || !is.finite(cfg$seed) || cfg$seed<1 || cfg$seed>2147483646 || cfg$seed!=floor(cfg$seed)) stop('Invalid seed')
  if(length(cfg$starts)!=1L || !is.finite(cfg$starts) || cfg$starts<1 || cfg$starts>100 || cfg$starts!=floor(cfg$starts)) stop('Invalid rotation starts')
  if (any(!is.finite(cfg$L)) || any(!is.finite(cfg$Phi))) stop('Nonfinite matrices')
  if (!isSymmetric(cfg$Phi) || any(abs(diag(cfg$Phi)-1)>1e-8)) stop('Phi must be symmetric with unit diagonal')
  chol(cfg$Phi)
  check_rank(cfg$L)
  if(rcond(cfg$Phi)<1e-8) stop("Phi is numerically ill-conditioned")
  cfg$theta <- 1-diag(cfg$L %*% cfg$Phi %*% t(cfg$L))
  if(any(cfg$theta <= 1e-6)) stop('Nonpositive population residual variance')
  cfg$names <- paste0('x',seq_len(nrow(cfg$L)))
  cfg$factors <- c(if(cfg$model=='besem') 'G',paste0('F',seq_len(cfg$k)))
  if(ncol(cfg$L)!=length(cfg$factors)) stop('Invalid Lambda dimensions')
  rownames(cfg$L)<-cfg$names; colnames(cfg$L)<-cfg$factors
  cfg$keys <- setNames(lapply(seq_len(cfg$k),function(j) cfg$names[cfg$primary==j]),paste0('F',seq_len(cfg$k)))
  if(any(lengths(cfg$keys)<3)) stop('Each domain must have at least three items')
  if(cfg$model=='besem' && any(abs(cfg$Phi-diag(ncol(cfg$L)))>1e-8)) stop('B-ESEM requires orthogonal factors')
  cfg$target <- if(cfg$type=='continuous' && cfg$model=='esem' && cfg$rotation=='target') bifactory::make_target(cfg$keys,item_names=cfg$names) else NULL
  cfg
}
proportions <- function(cfg,j) if(is.null(cfg$itemProbs))cfg$probs else cfg$itemProbs[[j]]
item_cuts <- function(cfg,j){
  v<-proportions(cfg,j)
  qnorm(cumsum(v)[-length(v)])
}
# Retain diagnostics even when a sample cannot be fitted.
inspect_categories <- function(d,cfg,group){
  counts<-lapply(d,function(x)tabulate(as.integer(x),nbins=nlevels(x)))
  low<-min(unlist(counts))
  info<-cfg$diagnostics
  if(is.environment(info)){
    info$minCount<-min(info$minCount,low)
    info$rare<-info$rare+sum(unlist(counts)<5)
    if(low==0)info$empty<-c(info$empty,paste0(group,':',names(d)[vapply(counts,min,integer(1))==0]))
    if(isTRUE(cfg$pairDiagnostics)){
      a<-lapply(d,as.integer)
      for(i in seq_along(a))for(j in seq_len(i-1L)){
        tab<-tabulate(a[[i]]+length(counts[[i]])*(a[[j]]-1L),length(counts[[i]])*length(counts[[j]]))
        info$zeroCells<-info$zeroCells+sum(tab==0)
        info$cells<-info$cells+length(tab)
      }
    }
  }
  if(low==0)stop('Empty ordinal category in ',group)
}
# Deterministic standardized independent innovations.
innov <- function(n,dist) switch(dist, normal=rnorm(n), t5=rt(n,5)/sqrt(5/3), skew=(rchisq(n,3)-3)/sqrt(6), stop('Invalid distribution'))
generate_data <- function(cfg,n) {
  p<-nrow(cfg$L); q<-ncol(cfg$L)
  f<-if(cfg$model=='second') outer(innov(n,cfg$dist),cfg$gamma)+sweep(matrix(innov(n*q,cfg$dist),n,q),2,sqrt(1-cfg$gamma^2),'*') else matrix(innov(n*q,cfg$dist),n,q)%*%chol(cfg$Phi)
  e<-sweep(matrix(innov(n*p,cfg$dist),n,p),2,sqrt(cfg$theta),'*')
  d<-as.data.frame(f%*%t(cfg$L)+e); names(d)<-cfg$names
  if(cfg$type=='ordinal') {
    # Fixed population thresholds, standard normal quantiles. For nonnormal innovations
    # these are thresholds, not exact marginal category probabilities.
    for(j in seq_len(p)){
      cuts<-item_cuts(cfg,j)
      d[[j]]<-ordered(cut(d[[j]],c(-Inf,cuts,Inf),labels=FALSE),levels=seq_len(length(cuts)+1L))
    }
  }
  d
}
perms <- function(v) { if(length(v)==1L) return(matrix(v,1)); do.call(rbind,lapply(v,function(x)cbind(x,perms(v[v!=x])))) }
# Signed permutation only: no arbitrary Procrustes rotation of SEs.
align <- function(est,se,pop,phi,besem) {
  q<-ncol(pop); cos<-crossprod(pop,est)/outer(sqrt(colSums(pop^2)),sqrt(colSums(est^2)))
  cos[!is.finite(cos)]<-0
  cand<-if(besem) cbind(1L,perms(seq.int(2L,q))) else perms(seq_len(q))
  sc<-apply(cand,1,function(z)sum(abs(cos[cbind(seq_len(q),z)])))
  idx<-cand[which.max(sc),]; s<-sign(cos[cbind(seq_len(q),idx)]); s[s==0]<-1
  list(est=sweep(est[,idx,drop=FALSE],2,s,'*'),se=se[,idx,drop=FALSE],phi=phi[idx,idx,drop=FALSE]*outer(s,s),congruence=abs(cos[cbind(seq_len(q),idx)]))
}
replicate_one <- function(cfg,n,r,data_override=NULL) {
  set_rep_seed(cfg,n,r)
  warns<-character(); stopifnot(cfg$type=='continuous')
  out<-tryCatch(withCallingHandlers({
    d<-if(is.null(data_override)) generate_data(cfg,n) else data_override
    if(cfg$type=='ordinal' && any(vapply(d,function(z) any(table(z)==0),logical(1)))) stop('Empty ordinal category')
    if(cfg$model=='esem') {
      if(cfg$type=='continuous') fit<-bifactory::esem(d,nfactors=cfg$k,rotation=cfg$rotation,target=if(cfg$rotation=='target') cfg$target else NULL,estimator=cfg$estimator,factor_names=cfg$factors,rotation_args=list(rstarts=as.integer(cfg$starts)),heywood_fix=FALSE,rotation.se=if(!is.null(data_override)) 'bordered' else 'delta')
    } else {
      fit<-bifactory::besem(d,specific_factors=cfg$keys,estimator=cfg$estimator,n_starts=as.integer(cfg$starts))
    }
    conv<-isTRUE(lavaan::lavInspect(bifactory::lavaan_fit(fit),'converged'))
    if(isFALSE(conv)) return(list(conv=FALSE,valid=FALSE,message='Did not converge'))
    if(!native_ok(bifactory::lavaan_fit(fit))) return(list(conv=TRUE,valid=FALSE,message='Native post-estimation admissibility check failed'))
    est<-as.matrix(bifactory::std_loadings(fit,digits=12)); est<-est[cfg$names,,drop=FALSE]
    if(any(!is.finite(est)) || ncol(est)!=ncol(cfg$L) || is.null(colnames(est)) || anyDuplicated(tolower(colnames(est)))) stop('Loadings unavailable or factor labels ambiguous')
    if(cfg$model=='besem') {
      g <- which(tolower(colnames(est))=='g')
      if(length(g)!=1L) stop('General factor G could not be identified')
      est <- est[,c(g,setdiff(seq_len(ncol(est)),g)),drop=FALSE]
    }
    ph<-as.matrix(bifactory::factor_correlations(fit,digits=12))
    if(is.null(colnames(ph)) || is.null(rownames(ph))) {
      # The identity is invariant to permutation, unlike an oblique solution.
      if(cfg$model!='besem' || !identical(dim(ph),c(ncol(est),ncol(est))) || any(!is.finite(ph)) || max(abs(ph-diag(ncol(est))))>1e-6) stop('Factor correlation labels unavailable')
      dimnames(ph)<-list(colnames(est),colnames(est))
    }
    if(cfg$model=='besem' && identical(dim(ph),c(ncol(est),ncol(est))) && all(is.finite(ph)) && max(abs(ph-diag(ncol(est))))<1e-10) dimnames(ph)<-list(colnames(est),colnames(est))
    ci<-match(tolower(colnames(est)),tolower(colnames(ph))); ri<-match(tolower(colnames(est)),tolower(rownames(ph)))
    if(anyNA(c(ci,ri))) stop('Factor correlation labels do not match loadings')
    ph<-ph[ri,ci,drop=FALSE]
    if(any(!is.finite(ph)) || nrow(ph)!=ncol(est) || !isSymmetric(unname(ph),tol=1e-7) || any(abs(diag(ph)-1)>1e-6)) stop('Estimated Phi unavailable')
    if(min(eigen((ph+t(ph))/2,symmetric=TRUE,only.values=TRUE)$values)<=1e-8 || any(1-diag(est%*%ph%*%t(est)) <= 1e-8) || (cfg$model=='besem' && max(abs(ph-diag(nrow(ph))))>1e-6)) return(list(conv=conv,valid=FALSE,message='Improper solution (Phi or residual variance)'))
    se<-matrix(NA_real_,nrow(est),ncol(est),dimnames=dimnames(est))
    par_args<-list(fit,digits=12)
    if('highlight_primary' %in% names(formals(bifactory::parameters))) par_args$highlight_primary<-FALSE
    par<-tryCatch(do.call(bifactory::parameters,par_args),error=function(e)NULL)
    if(is.null(par) || !is.data.frame(par) || !all(c('item','factor','std','se') %in% names(par))) stop('Incompatible parameters() format; check the installed version')
    for(i in seq_len(nrow(par))) {
      a<-match(tolower(as.character(par$item[i])),tolower(rownames(est))); b<-match(tolower(as.character(par$factor[i])),tolower(colnames(est)))
      if(!is.na(a)&&!is.na(b)) {
        v <- as.numeric(par$std[i]); e <- as.numeric(par$se[i])
        # Do not attach inference to a different rotation or scale.
        if(is.finite(v) && abs(v-est[a,b])<=1e-7 && is.finite(e) && e>0) se[a,b]<-e
      }
    }
    al<-align(est,se,if(is.null(cfg$reference)) cfg$L else cfg$reference,ph,cfg$model=='besem')
    # Get fit indices on the wrapper, not the auxiliary CFA; scaled indices for robust estimation.
    fi<-tryCatch({
      {
        keys<-if(cfg$estimator=='ML' && cfg$type=='continuous') c('cfi','tli','rmsea','srmr') else c('cfi.scaled','tli.scaled','rmsea.scaled','srmr')
        lavaan::fitMeasures(bifactory::lavaan_fit(fit),keys)
      }
    },error=function(e)numeric())
    lookup<-function(key){i<-grep(paste0('^',key,'(\\.scaled)?$'),names(fi)); if(length(i)) unname(fi[i[1]]) else NA_real_}
    list(conv=conv,valid=TRUE,est=as.vector(t(al$est)),se=as.vector(t(al$se)),phi=al$phi,congruence=min(al$congruence),fit=unname(vapply(c('cfi','tli','rmsea','srmr'),lookup,numeric(1))),message='')
  },warning=function(w){warns<<-c(warns,conditionMessage(w)); invokeRestart('muffleWarning')}),error=function(e)list(conv=NA,valid=FALSE,message=conditionMessage(e)))
  out$warnings<-head(unique(warns),20); out
}
run_batch <- function(n,first,last) {
  jsonlite::toJSON(lapply(seq.int(first,last),function(r)replicate_one(config,n,r)),auto_unbox=TRUE,na='null',digits=NA)
}

# v0.2: dedicated multigroup and anchored hierarchical models.
configure_base <- configure
configure <- function(json) {
  cfg <- configure_base(json)
  if (cfg$model == 'invariance') {
    if(cfg$type=='ordinal' && length(cfg$probs)<3)stop('Ordinal invariance requires at least three categories')
    if (!cfg$level %in% c('weak','strong','strict') || cfg$ratio < .1 || cfg$ratio > .9 || cfg$violItem < 1 || cfg$violItem > nrow(cfg$L)) stop('Invalid multigroup design')
    if (cfg$type=='ordinal' && cfg$level=='strict' && cfg$effect!=0) stop('Ordinal strict violation not implemented')
    if(cfg$level=='weak') { L2<-cfg$L; L2[cfg$violItem,cfg$primary[cfg$violItem]]<-L2[cfg$violItem,cfg$primary[cfg$violItem]]+cfg$effect; check_rank(L2) }
  }
  if (cfg$model == 'second') {
    if (cfg$k<3 || length(cfg$gamma)!=cfg$k || any(cfg$gamma<=0 | cfg$gamma>=1)) stop('Invalid second-order loadings')
    phi <- tcrossprod(cfg$gamma); diag(phi)<-1
    if (max(abs(phi-cfg$Phi))>1e-8) stop('Phi incompatible with gamma')
    cfg$anchors <- vapply(seq_len(cfg$k),function(j) which(cfg$primary==j)[1],integer(1))
    for(j in seq_len(cfg$k)) if(cfg$L[cfg$anchors[j],j]<=0 || any(abs(cfg$L[cfg$anchors[j],-j])>1e-10)) stop('Invalid anchors')
  }
  cfg
}
# Group 2 changes one population parameter on the unstandardized response scale.
generate_group <- function(cfg,n,changed=FALSE) {
  p<-nrow(cfg$L); q<-ncol(cfg$L); L<-cfg$L; theta<-cfg$theta; mu<-rep(0,p)
  i<-cfg$violItem; delta<-if(changed) cfg$effect else 0
  if(cfg$level=='weak') L[i,cfg$primary[i]]<-L[i,cfg$primary[i]]+delta
  if(cfg$level=='strong' && cfg$type=='continuous') mu[i]<-delta
  if(cfg$level=='strict') theta[i]<-theta[i]*exp(delta)
  f<-matrix(innov(n*q,cfg$dist),n,q)%*%chol(cfg$Phi)
  e<-sweep(matrix(innov(n*p,cfg$dist),n,p),2,sqrt(theta),'*')
  d<-as.data.frame(sweep(f%*%t(L)+e,2,mu,'+')); names(d)<-cfg$names
  if(cfg$type=='ordinal') {

    for(j in seq_len(p)) {
      cuts<-item_cuts(cfg,j)
      shift<-if(cfg$level=='strong' && j==i) delta else 0
      d[[j]]<-ordered(cut(d[[j]],breaks=c(-Inf,cuts+shift,Inf),labels=FALSE),levels=seq_len(length(cuts)+1L))
    }
    inspect_categories(d,cfg,if(changed)'B' else 'A')
  }
  d
}
fit_indices_native <- function(fit,robust=TRUE) {
  keys<-if(robust)c('cfi.scaled','tli.scaled','rmsea.scaled','srmr') else c('cfi','tli','rmsea','srmr')
  tryCatch({z<-lavaan::fitMeasures(fit,keys); unname(z[match(keys,names(z))])},error=function(e)rep(NA_real_,4))
}
# Check the actual native lavaan solution (never an auxiliary CFA).
native_ok <- function(fit) {
  isTRUE(lavaan::lavInspect(fit,'converged')) && isTRUE(lavaan::lavInspect(fit,'post.check'))
}
replicate_invariance <- function(cfg,n) {
  n1<-floor(n*cfg$ratio+0.5); n2<-n-n1
  if(min(n1,n2)<20)stop('Groups are too small')
  a<-generate_group(cfg,n1); b<-generate_group(cfg,n2,TRUE)
  a$grp<-'A';b$grp<-'B'; d<-rbind(a,b)
  spec<-do.call(bifactory::specify_model,c(cfg$keys,list(data=d,group='grp',ordered=cfg$type=='ordinal',estimator=cfg$estimator,missing='listwise')))
  inv<-if(cfg$type=='ordinal')bifactory::esem_invariance(spec,model='esem',through='strict',cores=1L,verbose=FALSE,rotation.se='bordered') else bifactory::esem_invariance(spec,model='esem',through='strict',cores=1L,verbose=FALSE)
  if(length(inv$notes)) for(msg in unique(unlist(inv$notes)))warning('bifactory: ',msg,call.=FALSE)
  if(!is.null(inv$fallback_from))stop('Unexpected fallback model')
  prev<-switch(cfg$level,weak='configural',strong='weak',strict='strong')
  pair<-inv$models[c(prev,cfg$level)]
  if(length(pair)!=2 || any(vapply(pair,is.null,logical(1))))return(list(conv=FALSE,valid=FALSE,message='Model pair not estimated'))
  fs<-lapply(pair,bifactory::lavaan_fit)
  if(!all(vapply(fs,function(f)isTRUE(lavaan::lavInspect(f,'converged')),logical(1))))return(list(conv=FALSE,valid=FALSE,message='Model pair did not converge'))
  if(!all(vapply(fs,native_ok,logical(1))))return(list(conv=TRUE,valid=FALSE,message='Improper model pair'))
  if(cfg$type=='ordinal'){
    if(!all(vapply(fs,function(f) identical(f@Options$rotation.se,'bordered') && 'scaled.shifted' %in% names(f@test),logical(1))))stop('Adjusted ordinal test or bordered method unavailable')
  }
  lrt<-inv$lrt[[cfg$level]]
  if(is.null(lrt))stop('LRT unavailable')
  if(cfg$type=='ordinal'){
    cfg$diagnostics$lrtHeading<-attr(lrt,'heading')
    cfg$diagnostics$df<-vapply(fs,function(f)as.numeric(lavaan::fitMeasures(f,'df')),numeric(1))
    cfg$diagnostics$parameterization<-vapply(fs,function(f)f@Options$parameterization,character(1))
  }
  pn<-grep('Pr\\(',names(lrt),value=TRUE)
  if(length(pn)!=1)stop('LRT p-value column not found')
  pv<-tail(as.numeric(lrt[[pn]]),1)
  # An equality test needs a genuinely more constrained model.
  dfs<-vapply(fs,function(f)as.numeric(lavaan::fitMeasures(f,'df')),numeric(1))
  if(any(!is.finite(dfs)) || dfs[2]<=dfs[1]) stop('Invalid nested model degrees of freedom')
  if(cfg$type=='ordinal' && (!('Df diff' %in% names(lrt))||!isTRUE(all.equal(as.numeric(tail(lrt[['Df diff']],1)),as.numeric(diff(dfs))))))stop('Unexpected adjusted test degrees of freedom')
  if(length(pv)!=1 || !is.finite(pv) || pv<0 || pv>1)return(list(conv=TRUE,valid=FALSE,message='LRT unavailable'))
  f1<-fit_indices_native(fs[[1]],cfg$estimator!='ML'); f2<-fit_indices_native(fs[[2]],cfg$estimator!='ML')
  delta<-f2-f1
  list(conv=TRUE,valid=TRUE,dfChange=unname(diff(dfs)),testMethod=if(cfg$type=='ordinal')'bordered scaled-shifted' else cfg$estimator,pvalue=pv,fit=c(delta[1],delta[3],NA_real_,NA_real_),message='')
}
# A priori EWC anchor restrictions identify the first-order axes. Marker
# loadings fix scale; the higher-order factor variance is fixed to one.
hierarchy_syntax <- function(cfg) {
  lines<-vapply(seq_len(cfg$k),function(j){
    terms<-vapply(seq_along(cfg$names),function(i){
      if(i==cfg$anchors[j])paste0('1*',cfg$names[i])
      else if(i %in% cfg$anchors)paste0('0*',cfg$names[i])
      else paste0('NA*',cfg$names[i])
    },character(1))
    paste(cfg$factors[j],'=~',paste(terms,collapse=' + '))
  },character(1))
  pairs<-combn(cfg$factors,2)
  paste(c(lines,paste('H =~',paste(paste0('NA*',cfg$factors),collapse=' + ')), 'H ~~ 1*H',apply(pairs,2,function(x)paste(x[1],'~~',paste0('0*',x[2])))),collapse='\n')
}
replicate_hierarchy <- function(cfg,n) {
  d<-generate_data(cfg,n)
  if(cfg$type=='ordinal')inspect_categories(d,cfg,'sample')
  fit<-lavaan::sem(hierarchy_syntax(cfg),data=d,estimator=cfg$estimator,ordered=if(cfg$type=='ordinal')cfg$names else NULL,std.lv=FALSE,auto.fix.first=FALSE,auto.cov.y=FALSE)
  if(!isTRUE(lavaan::lavInspect(fit,'converged')))return(list(conv=FALSE,valid=FALSE,message='Did not converge'))
  if(!native_ok(fit))return(list(conv=TRUE,valid=FALSE,message='Improper hierarchical solution'))
  V<-tryCatch(lavaan::lavInspect(fit,'vcov'),error=function(e)NULL)
  if(is.null(V) || any(!is.finite(V)) || rcond(V)<1e-12) return(list(conv=TRUE,valid=FALSE,message='Hierarchy parameter covariance is singular or ill-conditioned'))
  st<-lavaan::standardizedSolution(fit,type='std.all',se=TRUE)
  if(cfg$type=='ordinal')capture_thresholds(st,cfg)
  est<-se<-matrix(NA_real_,nrow(cfg$L),cfg$k); g<-gs<-rep(NA_real_,cfg$k)
  for(j in seq_len(cfg$k)) {
    for(i in seq_along(cfg$names)) {
      a<-which(st$lhs==cfg$factors[j] & st$op=='=~' & st$rhs==cfg$names[i])
      if(length(a)==1){est[i,j]<-st$est.std[a];se[i,j]<-st$se[a]}
    }
    a<-which(st$lhs=='H' & st$op=='=~' & st$rhs==cfg$factors[j])
    if(length(a)==1){g[j]<-st$est.std[a];gs[j]<-st$se[a]}
  }
  if(any(!is.finite(c(est,g))))stop('Hierarchical parameters unavailable')
  if(sum(g*cfg$gamma)<0)g<--g # global sign only; SE invariant
  if(any(abs(g)>1+1e-6))return(list(conv=TRUE,valid=FALSE,message='Improper second-order loading'))
  cong<-colSums(est*cfg$L)/sqrt(colSums(est^2)*colSums(cfg$L^2))
  list(conv=TRUE,valid=TRUE,est=c(as.vector(t(est)),g),se=c(as.vector(t(se)),gs),congruence=min(cong),fit=fit_indices_native(fit,cfg$estimator!='ML'),message='')
}
replicate_base <- replicate_one
replicate_one <- function(cfg,n,r) {
  if(cfg$model %in% c('esem','besem') && cfg$type=='continuous')return(replicate_base(cfg,n,r))
  set_rep_seed(cfg,n,r)
  info<-new.env(parent=emptyenv())
  if(cfg$type=='ordinal'){
    info$minCount<-Inf;info$rare<-0L
    if(isTRUE(cfg$pairDiagnostics)){info$zeroCells<-0;info$cells<-0}
    cfg$diagnostics<-info
  }
  warns<-character()
  out<-tryCatch(withCallingHandlers(if(cfg$model=='invariance')replicate_invariance(cfg,n) else if(cfg$model=='second')replicate_hierarchy(cfg,n) else {
    d <- generate_data(cfg,n)
    inspect_categories(d,cfg,'sample')
    ordinal_exploratory(cfg,d)
  },warning=function(w){warns<<-c(warns,conditionMessage(w));invokeRestart('muffleWarning')}),error=function(e)list(conv=NA,valid=FALSE,message=conditionMessage(e)))
  if(cfg$type=='ordinal'){
    out$ordinal<-as.list(info)
    inferred<-identical(cfg$ordinalEngine,'bifactory') && cfg$model=='besem' && isTRUE(out$conv)
    out$convergence<-if(inferred)'inferred' else if(isTRUE(out$conv))'confirmed' else if(isFALSE(out$conv))'failed' else 'unknown'
    if(inferred)out$conv<-NA
    out$failure<-if(out$valid)'none' else if(length(info$empty))'empty category' else if(isFALSE(out$conv))'fit failure' else if(grepl('SE|standard error',out$message))'inference' else if(grepl('rotation',out$message,ignore.case=TRUE))'rotation' else if(isTRUE(out$conv)||inferred)'post-check' else 'unclassified error'
  }
  out$warnings<-head(unique(warns),20);out
}


# v0.12.0 scientific safeguards. Full rank is necessary, not sufficient for identification.
check_rank <- function(L, tol=1e-8) {
  d <- svd(L,nu=0,nv=0)$d
  if(length(d)!=ncol(L) || max(d)<=0 || min(d)/max(d)<=tol) stop('Lambda is rank deficient or numerically ill-conditioned')
  invisible(d)
}
set_rep_seed <- function(cfg,n,r) {
  RNGkind("Mersenne-Twister", "Inversion", "Rejection")
  base<-as.double(cfg$seed)
  base<-2026+(base-2026)*1000003
  set.seed(as.integer((base+as.double(n)*100003+r)%%2147483646+1))
}
# Deterministic artificial observations whose unbiased sample covariance is exactly S.
# They are used ONLY to estimate a population orientation, never inferential SEs.
exact_cov_data <- function(cfg) {
  S <- cfg$L %*% cfg$Phi %*% t(cfg$L) + diag(cfg$theta)
  p <- nrow(S); m <- max(2*p+2L, 200L)
  Q <- qr.Q(qr(cbind(rep(1,m), outer(seq_len(m),seq_len(p),function(i,j) cos(pi*(i-.5)*j/m)))))
  X <- sqrt(m-1)*Q[,-1,drop=FALSE] %*% chol(S)
  d <- as.data.frame(X); names(d)<-cfg$names
  stopifnot(max(abs(stats::cov(d)-S))<1e-8)
  d
}
# The exploratory ordinal reference uses two rotations of the same latent correlation matrix.
prepare_reference <- function(cfg) {
  if(cfg$model %in% c('invariance','second')) return(list(truth=as.vector(t(cfg$L)),kind='identified input scale',eligible=TRUE,note='No exploratory population rotation in this decision path.'))
  raw <- cfg; raw$reference<-NULL
  if(cfg$type=='continuous') {
    # ML and MLR share the ML objective; calibration SEs are deliberately ignored.
    raw$estimator<-'ML'
    d<-exact_cov_data(raw)
    a<-replicate_base(raw,nrow(d),90001L,data_override=d)
    b<-replicate_base(raw,nrow(d),90002L,data_override=d)
  } else {
    set_rep_seed(cfg,10000,90001)
    a<-ordinal_exploratory(raw)
    set_rep_seed(cfg,10000,90002)
    b<-ordinal_exploratory(raw)
  }
  if(!isTRUE(a$valid) || !isTRUE(b$valid) || !all(is.finite(c(a$est,b$est)))) stop('Population orientation calibration failed: ',a$message,' / ',b$message)
  p<-nrow(cfg$L); q<-ncol(cfg$L)
  A<-matrix(a$est,p,q,byrow=TRUE); B<-matrix(b$est,p,q,byrow=TRUE)
  B<-align(B,matrix(NA_real_,p,q),A,b$phi,cfg$model=='besem')$est
  gap<-max(abs(A-B)); tolerance<-0.005
  # A large residual indicates inconsistent orientation/solution: do not continue.
  if(gap>tolerance) stop('Unstable population orientation: maximum calibration difference ',signif(gap,4))
  {
    S <- cfg$L %*% cfg$Phi %*% t(cfg$L)
    err <- max(abs((A %*% a$phi %*% t(A)-S)[row(S)!=col(S)]))
    if(!is.finite(err) || err>0.005) stop('Population calibration does not reproduce the known off-diagonal covariance: ',signif(err,4))
  }
  if(cfg$type=='ordinal'){
    if(err>1e-4)stop('Population correlation reproduction failed')
    return(list(truth=as.vector(t(A)),kind='Latent correlation matrix with numerical rotation',phi=a$phi,
      referenceEngine='lavaan ML on latent correlations',sampleEngine=if(is.null(cfg$ordinalEngine))'lavaan' else 'bifactory',
      eligible=TRUE,gap=gap,covarianceError=err,rotationResidual=max(a$rotationResidual,b$rotationResidual),
      note=if(cfg$dist=='normal')'Gaussian latent response correlation. Two rotations checked. Experimental ordinal candidate.' else 'Nonnormal latent responses. Polychoric misspecification may affect recovery. Conditional candidate only.'))
  }
  ref<-A
  list(truth=as.vector(t(ref)),kind='exact covariance, fitted rotation',eligible=TRUE,gap=gap,note='Point-reference calibration; verify numerical equivalence externally.')
}
# Attach the reference to the R configuration as well as the browser snapshot.
configure_checked <- configure
configure <- function(json) {
  cfg<-configure_checked(json)
  if(!is.null(cfg$ordinalEngine)){
    if(!identical(cfg$ordinalEngine,'bifactory') || cfg$type!='ordinal' || !cfg$model %in% c('esem','besem'))stop('Invalid ordinal engine')
    fun<-if(cfg$model=='esem')'esem_ordered' else 'besem_ordered'
    if(!fun %in% getNamespaceExports('bifactory'))stop('Installed bifactory lacks ',fun,'. Select Direct lavaan or install a compatible build.')
  }
  ref<-prepare_reference(cfg)
  if(cfg$model %in% c('esem','besem')) cfg$reference<-matrix(ref$truth,nrow(cfg$L),ncol(cfg$L),byrow=TRUE)
  if(cfg$model=='second') ref$truth<-c(ref$truth,cfg$gamma)
  if(cfg$model=='invariance' && cfg$type=='ordinal') {ref$eligible<-TRUE;ref$note<-'Adjusted ordinal test under evaluation. Conditional candidate only.'}
  if(cfg$type=='ordinal' && cfg$model!='invariance'){
    ref$cuts<-unlist(lapply(seq_along(cfg$names),function(j)item_cuts(cfg,j)),use.names=FALSE)
    if(cfg$model=='second')ref$phi<-cfg$Phi
  }
  cfg$reference_info<-ref
  cfg
}
# The delta scale keeps latent responses standardized in a single group.
ordinal_exploratory <- function(cfg,d=NULL) {
  b <- cfg$model=='besem'
  p <- nrow(cfg$L); q <- ncol(cfg$L)
  syn <- paste(paste0('efa("block")*',cfg$factors,collapse=' + '),'=~',paste(cfg$names,collapse=' + '))
  rot <- if(b) 'target' else cfg$rotation
  args <- list(orthogonal=b,rstarts=if(is.null(d))max(20L,as.integer(cfg$starts)) else as.integer(cfg$starts),gpa.tol=1e-8,row.weights='none')
  if(rot=='geomin')args$geomin.epsilon<-.001
  if(rot=='target'){
    T <- matrix(0,p,q,dimnames=dimnames(cfg$L))
    T[cbind(seq_len(p),cfg$primary+as.integer(b))] <- NA_real_
    if(b) T[,1] <- NA_real_
    args$target <- T
  }
  pop <- is.null(d)
  opt <- list(model=syn,ordered=cfg$names,std.lv=TRUE,parameterization='delta',
              rotation=rot,rotation.args=args)
  if(pop){
    S <- cfg$L %*% cfg$Phi %*% t(cfg$L)+diag(cfg$theta)
    opt$ordered<-NULL
    opt <- c(opt,list(sample.cov=S,sample.nobs=10000L,sample.cov.rescale=FALSE,
        estimator='ML',rotation.se='bordered',correlation=FALSE))
  }else opt <- c(opt,list(data=d,estimator='WLSMV',rotation.se='delta'))
  native <- !pop && identical(cfg$ordinalEngine,'bifactory')
  if(native){oldOptions<-options(mc.cores=1L);on.exit(options(oldOptions),add=TRUE)}
  if(native && b){
    obj<-suppressMessages(withCallingHandlers(bifactory::besem_ordered(data=d,
       specific_factors=cfg$keys,indicators=cfg$names,method='rotation',n_starts=as.integer(cfg$starts)),
       warning=function(w)if(grepl('converg|failed',conditionMessage(w),ignore.case=TRUE))stop(conditionMessage(w))))
    est<-obj$std_rotated_loadings[cfg$names,cfg$factors,drop=FALSE]
    se<-obj$se_loadings[cfg$names,cfg$factors,drop=FALSE]
    ph<-diag(q)
    if(!identical(cfg$planning,'practical') && any(!is.finite(se)|se<=0))stop('Invalid native bifactor SE')
    measures<-vapply(c('cfi','tli','rmsea','srmr'),function(k){
      x<-obj$wlsmv_stats[[k]]; if(length(x)==1 && is.finite(x))as.numeric(x) else NA_real_
    },numeric(1),USE.NAMES=FALSE)
    rotOK<-NULL
  }else{
  if(native){
    obj<-suppressMessages(bifactory::esem_ordered(data=d,nfactors=cfg$k,indicators=cfg$names,
      factor_names=cfg$factors,method='lavaan',rotation=rot,target=args$target,
      heywood_fix=FALSE,estimator='WLSMV',rotation.se='delta'))
    fit<-bifactory::lavaan_fit(obj)
  }else fit <- do.call(lavaan::cfa,opt)
  if(!isTRUE(lavaan::lavInspect(fit,'converged')))return(list(conv=FALSE,valid=FALSE,message='Ordinal EFA did not converge'))
  rotOK <- tryCatch(fit@internal$rotation[[1]][[1]]$converged,error=function(e)NULL)
  if(!is.null(rotOK)&&!isTRUE(rotOK))stop('Rotation reported nonconvergence')
  if(!native_ok(fit))return(list(conv=TRUE,valid=FALSE,message='Ordinal post-check failed'))
  st <- lavaan::standardizedSolution(fit,se=!pop,zstat=FALSE,pvalue=FALSE,ci=FALSE)
  a <- st[st$op=='=~',]
  ix <- cbind(match(a$rhs,cfg$names),match(a$lhs,cfg$factors))
  if(nrow(a)!=p*q||anyNA(ix)||anyDuplicated(as.data.frame(ix)))stop('Ordinal loading labels unavailable')
  est <- se <- matrix(NA_real_,p,q)
  est[ix] <- a$est.std
  if(!pop){
    se[ix] <- a$se
    if(!identical(cfg$planning,'practical') && any(!is.finite(se)|se<=0))return(list(conv=TRUE,valid=FALSE,message='Missing or invalid rotation-adjusted SE'))
  }
  ph <- as.matrix(lavaan::lavInspect(fit,'cor.lv'))[cfg$factors,cfg$factors,drop=FALSE]
  measures<-if(pop)NULL else fit_indices_native(fit)
  }
  if(any(!is.finite(est))||min(eigen(ph,symmetric=TRUE,only.values=TRUE)$values)<=1e-8||
     any(diag(est%*%ph%*%t(est))>=1-1e-8)||(b&&max(abs(ph-diag(q)))>1e-6))
    return(list(conv=TRUE,valid=FALSE,message='Improper ordinal solution'))
  if(!pop && is.environment(cfg$diagnostics)){
    custom<-b && identical(cfg$ordinalEngine,'bifactory')
    if(!custom){
      capture_thresholds(st,cfg)
      cfg$diagnostics$parameterization<-fit@Options$parameterization
      Rpoly<-tryCatch(lavaan::lavInspect(fit,'sampstat')$cov,error=function(e)NULL)
      if(isTRUE(cfg$pairDiagnostics))cfg$diagnostics$weightRcond<-tryCatch(rcond(lavaan::lavInspect(fit,'wls.v')),error=function(e)NA_real_)
    }else Rpoly<-obj$polychoric
    if(is.matrix(Rpoly)&&all(is.finite(Rpoly))){
      cfg$diagnostics$maxAbsPoly<-max(abs(Rpoly[lower.tri(Rpoly)]))
      cfg$diagnostics$minEigen<-min(eigen(Rpoly,symmetric=TRUE,only.values=TRUE)$values)
    }
  }
  # Independent first-order check on the standardized loading scale.
  # Orthogonal tangent: skew-symmetric directions. Oblique tangent:
  # L_j += t L_i, L_i -= t Phi_ij L_i to restore unit factor variances.
  G <- switch(rot,
    target=est*(!is.na(args$target)),
    geomin={v<-est^2+.001; (2/q)*est/v*exp(rowMeans(log(v)))},
    oblimin=est*(rowSums(est^2)-est^2),stop('Unsupported ordinal rotation'))
  H <- crossprod(est,G)
  gradient <- max(abs(if(b) H-t(H) else H-ph*diag(H)))
  if(!is.finite(gradient)||gradient>1e-4)stop('Rotation stationarity residual: ',signif(gradient,5))
  al <- align(est,se,if(is.null(cfg$reference))cfg$L else cfg$reference,ph,b)
  list(conv=TRUE,valid=TRUE,rotationResidual=gradient,rotationFlag=if(is.null(rotOK))NA else rotOK,
       est=as.vector(t(al$est)),se=as.vector(t(al$se)),phi=al$phi,
       congruence=min(al$congruence),fit=measures,message='')
}

capture_thresholds <- function(st,cfg){
  if(!is.environment(cfg$diagnostics))return(invisible(NULL))
  t<-st[st$op=='|',]
  keys<-unlist(lapply(seq_along(cfg$names),function(j)paste0(cfg$names[j],'|t',seq_along(item_cuts(cfg,j)))))
  ix<-match(keys,paste0(t$lhs,'|',t$rhs))
  if(!anyNA(ix)){
    cfg$diagnostics$threshold<-t$est.std[ix]
    cfg$diagnostics$thresholdSE<-t$se[ix]
  }
}
