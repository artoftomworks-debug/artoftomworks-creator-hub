import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRenderServices} from '../runner.mjs';

const node=(class_type,inputs)=>({class_type,inputs});
function workflow(video){
 if(video)return {
  '1':node('UNETLoader',{unet_name:'video/Dasiwa Base.safetensors'}),
  '2':node('MiniMaxH3ImageToVideo',{prompt:'',width:832,height:480}),
  '3':node('KSampler',{model:['1',0],positive:['2',0],seed:12}),
  '4':node('CreateVideo',{images:['3',0],fps:24}),
  '5':node('SaveVideo',{video:['4',0],filename_prefix:'Original'}),
 };
 return {
  '1':node('CheckpointLoaderSimple',{ckpt_name:'images/Krea Base.safetensors'}),
  '2':node('CLIPTextEncode',{text:'',clip:['1',1]}),
  '3':node('EmptyLatentImage',{width:832,height:480}),
  '4':node('KSampler',{model:['1',0],positive:['2',0],latent_image:['3',0],seed:12}),
  '5':node('SaveImage',{images:['4',0],filename_prefix:'Original'}),
 };
}

test('runner names group and single outputs after the actual selected image or H3 model',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'hub-model-names-'));
 const sources=[workflow(true),workflow(false)];
 const objects=Object.fromEntries(sources.flatMap(source=>Object.values(source).map(n=>[n.class_type,{}])));
 const runner=createRenderServices({root,getObjects:async()=>objects,liveSocket:null});
 try{
  for(const [source,mode,field,model] of [
   [sources[0],'video','unet_name','Dasiwa Selected'],
   [sources[1],'image','ckpt_name','Krea Selected']
  ]){
   for(const group of [true,false]){
    const run=await runner.prepare({
     backend:'http://127.0.0.1:8188',
     projectId:'model-names',
     projectName:'Test',
     source,width:832,height:480,
     ...(group?{batch:{id:'test-batch'}}:{}),
     shots:[{id:'shot-1',prompt:'Landscape',duration:3,controls:{models:[{
      node:'1',key:field,name:'models/'+model+'.safetensors'
     }]}}]
    });
    const job=(await runner.load(run.id)).jobs[0];
    assert.equal(job.mode,mode);
    assert.ok(job.prefix.endsWith('_01_'+model.replaceAll(' ','_')),job.prefix);
    assert.equal(job.prompt[job.output].inputs.filename_prefix,job.prefix);
   }
  }
 }finally{
  runner.close();
  await rm(root,{recursive:true,force:true});
 }
});
