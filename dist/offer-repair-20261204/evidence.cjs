const {getApi,save}=require('./audit.cjs');
(async()=>{const api=await getApi(), out={};
for(const [key,path,params] of [
 ['5014','/offers/62956cbc-da18-436f-8163-b8704859c7b8'],
 ...['3522930003212','3337875597227','5903031280944','5711313006737'].map(ean=>[ean,'/offers/hint',{ean}])
]) {try{out[key]=(await api.get(path,{params})).data;}catch(e){out[key]={status:e.response?.status,error:e.response?.data};}}
save('evidence',out);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
