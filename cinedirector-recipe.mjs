const kinds={ArtofTomworksH3Director:'h3',ArtofTomworksLTXDirector:'ltx'};
export function readDirectorRecipe(metadata){
 for(const field of ['prompt','comment','description']){
  let value;
  try{value=JSON.parse(metadata?.fields?.[field]);}catch{continue;}
  let graph=value?.prompt||value;
  if(typeof graph==='string'){try{graph=JSON.parse(graph);}catch{continue;}}
  const director=Object.values(graph||{}).find(node=>Object.hasOwn(kinds,node?.class_type));
  if(!director)continue;
  const inputs=director.inputs||{};
  const image=Array.isArray(inputs.first_frame)&&graph[inputs.first_frame[0]];
  return {kind:kinds[director.class_type],prompt:typeof inputs.prompt==='string'?inputs.prompt:'',
   seconds:inputs.duration_seconds,camera:inputs.camera,speed:inputs.camera_speed,
   source:image?.class_type==='LoadImage'&&typeof image.inputs?.image==='string'?image.inputs.image:''};
 }
 return null;
}
