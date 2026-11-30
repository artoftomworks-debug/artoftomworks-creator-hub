import test from 'node:test';
import assert from 'node:assert/strict';
import {continuityPrompt,continuityWarnings,hasActiveVideoStart,normalizeContinuity,START_IMAGE_REQUIRED,VIDEO_CONTINUITY} from '../video-continuity.mjs';

test('the start-image instruction requires an active image and keeps requested movement',()=>{
 const base='She lifts the cup slowly.';
 const instruction=VIDEO_CONTINUITY.find(option=>option.id==='start').text;
 const options={start:true,setting:true};
 assert.equal(hasActiveVideoStart({image:'picture',useImage:false}),false);
 assert.equal(hasActiveVideoStart({image:'picture'}),true);
 assert.deepEqual(continuityWarnings(base,{},options,false),[START_IMAGE_REQUIRED]);
 assert.ok(!continuityPrompt(base,{},'',options,false).includes(instruction));
 const result=continuityPrompt(base,{},'',options,true);
 assert.ok(result.startsWith(base));
 assert.ok(result.includes(instruction));
 assert.equal(continuityPrompt(result,{},'',options,true),result);
});

test('edited additions combine with existing camera and audio prompt text',()=>{
 const result=continuityPrompt('She turns.',{enabled:true,camera:'push'},'Audio: quiet breath.',{people:'Keep the original cast only.'},true);
 assert.match(result,/She turns\..*smooth dolly.*Audio: quiet breath\..*Keep the original cast only\./s);
 assert.deepEqual(normalizeContinuity({people:'  Keep the original cast only. ',unknown:true,lighting:false}),{people:'Keep the original cast only.'});
});

test('warns about new people, a cut and camera movement from the motion controls',()=>{
 const warnings=continuityWarnings('A second person enters, then cut to the street.',{enabled:true,camera:'orbit'},{people:true,shot:true,camera:true},true);
 assert.equal(warnings.length,3);
 assert.deepEqual(continuityWarnings('She smiles.',{enabled:true,camera:'static'},{camera:true},true),[]);
});
