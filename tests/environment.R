# Rscript tests/environment.R [optional path to a previously recorded environment.txt]
source('R/engine.R')
x<-package_versions()
a<-commandArgs(TRUE)
if(length(a))stopifnot(identical(x,readLines(a[1],warn=FALSE)))
cat(x,'\n',sep='')
