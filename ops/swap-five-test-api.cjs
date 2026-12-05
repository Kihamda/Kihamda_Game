const fs=require('fs'),vm=require('vm');
let source=fs.readFileSync('site/swap-five.js','utf8');source=source.replace('return {makeSession,sums};','return {makeSession,sums,makePuzzle,newState,play,undo,validState,easyCandidates,candidates};');module.exports=vm.runInThisContext(source+'\nswapFive');
