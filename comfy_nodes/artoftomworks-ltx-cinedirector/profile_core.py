"""Portable LTX 2.5 two-stage profiles. No model loading or network requests."""

import copy
import json
import math
import os
from pathlib import Path

SCHEMA = 'artoftomworks.ltx25-profiles'
TASK = 'ltx25-two-stage'
FIELDS = ('weight_dtype', 'clip_name', 'clip_device', 'video_vae', 'audio_vae', 'preview_vae', 'upscaler', 'video_cfg', 'audio_cfg', 'refine_video_cfg', 'refine_audio_cfg', 'sampler', 'refine_sampler', 'sigmas', 'refine_sigmas', 'image_strength', 'refine_strength', 'preprocess')
WEIGHTS = {'default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'}
ATTENTION = {'pytorch attention', 'comfy kitchen attention'}


class ProfileError(ValueError):
    def __init__(self, code, detail=''):
        self.code = code
        self.detail = str(detail)[:500]
        super().__init__(code + (': ' + self.detail if self.detail else ''))


def model_key(name):
    if not isinstance(name, str) or not name or len(name) > 1000 or '\x00' in name:
        raise ProfileError('invalid_model')
    return name.replace('\\', '/').casefold()


def basename(name):
    return model_key(name).split('/')[-1]


def sigma_values(value):
    if not isinstance(value, str) or len(value) > 5000:
        raise ProfileError('invalid_value', 'sigmas')
    try:
        numbers = [float(v.strip()) for v in value.split(',')]
    except ValueError:
        raise ProfileError('invalid_value', 'sigmas')
    if not 2 <= len(numbers) <= 101 or any(not math.isfinite(v) or not 0 <= v <= 1 for v in numbers) or numbers[-1] != 0 or numbers[0] <= 0 or any(a <= b for a,b in zip(numbers,numbers[1:])):
        raise ProfileError('invalid_value', 'sigmas must strictly descend to zero')
    return numbers


def clean_profile(raw):
    if not isinstance(raw, dict) or raw.get('task') != TASK:
        raise ProfileError('wrong_branch')
    model_key(raw.get('model'))
    values = raw.get('values')
    if not isinstance(values, dict) or any(k not in values for k in FIELDS):
        raise ProfileError('incomplete_profile')
    result = {}
    numeric = {'video_cfg': [0, 100, 0.1], 'audio_cfg': [0, 100, 0.1], 'refine_video_cfg': [0, 100, 0.1], 'refine_audio_cfg': [0, 100, 0.1], 'image_strength': [0, 1, 0.05], 'refine_strength': [0, 1, 0.05], 'preprocess': [0, 100, 1]}
    for key in FIELDS:
        value = values[key]
        if key in numeric:
            lower,upper,_ = numeric[key]
            if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or not lower <= value <= upper or key == 'preprocess' and not isinstance(value,int):
                raise ProfileError('invalid_value',key)
        elif not isinstance(value,str) or not value.strip() or len(value) > 5000 or '\x00' in value:
            raise ProfileError('invalid_value',key)
        if key in {'sigmas','refine_sigmas'}:sigma_values(value)
        result[key] = value
    if result['weight_dtype'] not in WEIGHTS or result['clip_device'] not in {'default','cpu'}:
        raise ProfileError('invalid_value','loader')
    rows = raw.get('loras',[])
    if not isinstance(rows,list) or len(rows)>24:raise ProfileError('invalid_loras')
    loras=[]
    for row in rows:
        if not isinstance(row,dict) or not isinstance(row.get('lora'),str) or not row['lora'] or len(row['lora'])>1000 or not isinstance(row.get('on'),bool):raise ProfileError('invalid_loras')
        item={'lora':row['lora'],'on':row['on']}
        for key in ['strength','strengthTwo']:
            if key=='strengthTwo' and row.get(key) is None:continue
            value=row.get(key)
            if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or abs(value)>4:raise ProfileError('invalid_loras')
            item[key]=value
        loras.append(item)
    return {'model':raw['model'],'task':TASK,'name':str(raw.get('name') or raw['model'])[:200],'values':result,'loras':loras,'source':str(raw.get('source') or 'User profile')[:300]}


def clean_bundle(raw):
    if not isinstance(raw, dict) or raw.get('schema') != SCHEMA or raw.get('version') != 1 or not isinstance(raw.get('profiles'), list) or len(raw['profiles']) > 256:
        raise ProfileError('invalid_bundle')
    profiles = [clean_profile(profile) for profile in raw['profiles']]
    keys = [model_key(p['model']) for p in profiles]
    if len(set(keys)) != len(keys):
        raise ProfileError('duplicate_model')
    return {'schema': SCHEMA, 'version': 1, 'profiles': profiles}


def check_available(profile, catalog):
    profile = clean_profile(profile)
    required = {'clip_name':'clips','video_vae':'vaes','audio_vae':'vaes','preview_vae':'preview_vaes','upscaler':'upscalers','sampler':'samplers','refine_sampler':'samplers'}
    values = copy.deepcopy(profile['values'])
    for field, group in required.items():
        choices = catalog.get(group, [])
        if values[field] not in choices:
            # Components can live in another subfolder on a recipient's machine.
            matches = [name for name in choices if basename(name) == basename(values[field])]
            if field in {'clip_name','video_vae','audio_vae','preview_vae','upscaler'} and len(matches) == 1:
                values[field] = matches[0]
            else:
                raise ProfileError('missing_component', field + ' / ' + values[field])
    profile['values'] = values
    for row in profile['loras']:
        if row['on'] and row['lora'] not in catalog.get('loras', []):
            matches = [name for name in catalog.get('loras', []) if basename(name) == basename(row['lora'])]
            if len(matches) != 1:
                raise ProfileError('missing_component', 'LoRA / ' + row['lora'])
            row['lora'] = matches[0]
    return profile


UI_FIELDS = {'UNETLoader': ['unet_name', 'weight_dtype'], 'ArtofTomworksLTXModelLoader': ['unet_name', 'weight_dtype', 'profile_model'], 'CLIPLoader': ['clip_name', 'type', 'device'], 'VAELoader': ['vae_name'], 'VAELoaderKJ': ['vae_name', 'device', 'weight_dtype'], 'KSamplerSelect': ['sampler_name'], 'LTXVDualCFGGuider': ['video_cfg', 'audio_cfg'], 'ManualSigmas': ['sigmas'], 'LTXVImgToVideoInplace': ['strength', 'bypass'], 'LTXVPreprocess': ['img_compression'], 'LatentUpscaleModelLoader': ['model_name'], 'PrimitiveInt': ['value'], 'PrimitiveFloat': ['value'], 'PrimitiveBoolean': ['value'], 'PrimitiveString': ['value'], 'PrimitiveStringMultiline': ['value']}

def api_graph(raw):
    if isinstance(raw, dict) and isinstance(raw.get('prompt'), dict):
        return raw['prompt']
    if isinstance(raw, dict) and raw and all(isinstance(v, dict) and 'class_type' in v for v in raw.values()):
        return raw
    if not isinstance(raw, dict) or not isinstance(raw.get('nodes'), list) or not isinstance(raw.get('links'), list) or raw.get('definitions', {}).get('subgraphs'):
        raise ProfileError('api_export_needed')
    links = {row[0]: row for row in raw['links'] if isinstance(row, list) and len(row) == 6}
    graph = {}
    for node in raw['nodes']:
        if node.get('type') in {'Note', 'MarkdownNote'} or node.get('mode') == 2:
            continue
        if node.get('mode') == 4:
            raise ProfileError('api_export_needed', 'bypass')
        kind = node['type']
        named = node.get('widgets_values_named')
        if isinstance(named, dict):
            values = dict(named)
        else:
            widgets = node.get('widgets_values') or []
            values = dict(zip(UI_FIELDS.get(kind, []), widgets))
            if kind == 'Power Lora Loader (rgthree)':
                values = {'lora_' + str(i): row for i, row in enumerate(widgets) if isinstance(row, dict) and isinstance(row.get('lora'), str)}
        for socket in node.get('inputs', []):
            if socket.get('link') is not None:
                link = links.get(socket['link'])
                if not link:
                    raise ProfileError('invalid_graph')
                values[socket['name']] = [str(link[1]), link[2]]
        graph[str(node['id'])] = {'class_type': kind, 'inputs': values}
    return graph


def extract_profile(raw):
    graph=api_graph(raw)
    if len(graph)>2000:raise ProfileError('invalid_graph')
    def one(kinds):
        found=[(k,n) for k,n in graph.items() if n.get('class_type') in kinds]
        if len(found)!=1:raise ProfileError('unsupported_graph',', '.join(kinds))
        return found[0]
    def scalar(value,seen=None):
        if not isinstance(value,list):return value
        seen=set() if seen is None else seen
        if len(value)!=2 or str(value[0]) in seen or len(seen)>20:raise ProfileError('unsupported_graph','scalar link')
        seen.add(str(value[0]));node=graph.get(str(value[0]),{})
        if node.get('class_type') not in {'PrimitiveInt','PrimitiveFloat','PrimitiveBoolean','PrimitiveString','PrimitiveStringMultiline'}:raise ProfileError('api_export_needed','linked value')
        return scalar(node['inputs']['value'],seen)
    def linked(link,kinds):
        if not isinstance(link,list) or len(link)!=2:raise ProfileError('unsupported_graph','missing connection')
        key=str(link[0]);node=graph.get(key,{})
        if node.get('class_type') not in kinds:raise ProfileError('unsupported_graph',', '.join(kinds))
        return key,node['inputs']
    _,up=one({'LTXVLatentUpsampler'})
    _,split=linked(up['inputs'].get('samples'),{'LTXVSeparateAVLatent'})
    first_id,first=linked(split.get('av_latent'),{'SamplerCustomAdvanced'})
    samples=[(k,n['inputs']) for k,n in graph.items() if n.get('class_type')=='SamplerCustomAdvanced']
    if len(samples)!=2:raise ProfileError('wrong_branch','exactly two sampling stages required')
    second_id,second=next((k,n) for k,n in samples if k!=first_id)
    _,unet=one({'UNETLoader','ArtofTomworksLTXModelLoader'})
    unet_id=next(k for k,n in graph.items() if n is unet)
    _,clip=one({'CLIPLoader'})
    if scalar(clip['inputs'].get('type'))!='ltxv':raise ProfileError('wrong_branch')
    if any(n.get('class_type') in {'MiniMaxH3ImageToVideo','LTXVAddGuide'} for n in graph.values()):raise ProfileError('wrong_branch')
    def stage(sample):
        _,guide=linked(sample.get('guider'),{'LTXVDualCFGGuider'})
        _,sampler=linked(sample.get('sampler'),{'KSamplerSelect'})
        _,schedule=linked(sample.get('sigmas'),{'ManualSigmas'})
        _,concat=linked(sample.get('latent_image'),{'LTXVConcatAVLatent'})
        _,image=linked(concat.get('video_latent'),{'LTXVImgToVideoInplace'})
        if scalar(image.get('bypass',False)):raise ProfileError('wrong_branch','image conditioning bypassed')
        return guide,sampler,schedule,image
    first_guide,first_sampler,first_schedule,first_image=stage(first)
    second_guide,second_sampler,second_schedule,second_image=stage(second)
    _,upstream=linked(second_image.get('latent'),{'LTXVLatentUpsampler'})
    if upstream!=up['inputs']:raise ProfileError('unsupported_graph','upscale chain')
    if first_image.get('vae')!=second_image.get('vae') or first_image.get('image')!=second_image.get('image'):raise ProfileError('unsupported_graph','different image/VAEs')
    _,video_vae=linked(first_image.get('vae'),{'VAELoader'})
    _,prep=linked(first_image.get('image'),{'LTXVPreprocess'})
    _,decode=one({'LTXVAudioVAEDecode'})
    _,audio_vae=linked(decode['inputs'].get('audio_vae'),{'VAELoader'})
    _,upscale_model=linked(up['inputs'].get('upscale_model'),{'LatentUpscaleModelLoader'})
    _,preview=one({'ModelPreviewOverrideKJ'})
    _,tiny=linked(preview['inputs'].get('vae'),{'VAELoaderKJ'})
    allowed={'UNETLoader','ArtofTomworksLTXModelLoader','Power Lora Loader (rgthree)','LoraLoader','LoraLoaderModelOnly','ModelPreviewOverrideKJ'}
    def model_chain(guide):
        chain=guide.get('model');seen=set();rows=[]
        while isinstance(chain,list):
            ident=str(chain[0])
            if ident in seen:raise ProfileError('invalid_graph')
            seen.add(ident);node=graph.get(ident,{});kind=node.get('class_type');inputs=node.get('inputs',{})
            if kind not in allowed:raise ProfileError('unsupported_patch',kind)
            if kind=='Power Lora Loader (rgthree)':
                rows.extend({**row,'on':bool(row.get('on')) and inputs.get('toggle_all') is not False} for row in inputs.values() if isinstance(row,dict) and isinstance(row.get('lora'),str))
            if kind in {'LoraLoader','LoraLoaderModelOnly'}:
                strength=scalar(inputs.get('strength_model'));clip_strength=scalar(inputs.get('strength_clip',strength))
                rows.append({'lora':scalar(inputs.get('lora_name')),'on':bool(strength or clip_strength),'strength':strength,'strengthTwo':clip_strength})
            if kind in {'UNETLoader','ArtofTomworksLTXModelLoader'}:
                if ident!=unet_id:raise ProfileError('unsupported_graph','different stage models')
                return list(reversed(rows))
            chain=inputs.get('model')
        raise ProfileError('unsupported_graph','model chain')
    rows=model_chain(first_guide)
    if rows!=model_chain(second_guide):raise ProfileError('unsupported_graph','different stage LoRAs')
    values={'weight_dtype':unet['inputs'].get('weight_dtype','default'),'clip_name':clip['inputs'].get('clip_name'),'clip_device':clip['inputs'].get('device','default'),
        'video_vae':video_vae.get('vae_name'),'audio_vae':audio_vae.get('vae_name'),'preview_vae':tiny.get('vae_name'),'upscaler':upscale_model.get('model_name'),
        'video_cfg':first_guide.get('video_cfg'),'audio_cfg':first_guide.get('audio_cfg'),'refine_video_cfg':second_guide.get('video_cfg'),'refine_audio_cfg':second_guide.get('audio_cfg'),
        'sampler':first_sampler.get('sampler_name'),'refine_sampler':second_sampler.get('sampler_name'),'sigmas':first_schedule.get('sigmas'),'refine_sigmas':second_schedule.get('sigmas'),
        'image_strength':first_image.get('strength'),'refine_strength':second_image.get('strength'),'preprocess':prep.get('img_compression')}
    return clean_profile({'model':scalar(unet['inputs'].get('unet_name')),'task':TASK,'values':{k:scalar(v) for k,v in values.items()},'loras':rows,'source':'Imported native LTX 2.5 two-stage workflow'})


class ProfileStore:
    def __init__(self, file):
        self.file = Path(file)

    def read(self):
        if not self.file.exists():
            return {'schema': SCHEMA, 'version': 1, 'profiles': []}
        return clean_bundle(json.loads(self.file.read_text(encoding='utf-8')))

    def save(self, profiles):
        incoming = clean_bundle({'schema': SCHEMA, 'version': 1, 'profiles': profiles})
        current = self.read(); merged = {model_key(p['model']): p for p in current['profiles']}
        merged.update({model_key(p['model']): p for p in incoming['profiles']})
        result = clean_bundle({'schema': SCHEMA, 'version': 1, 'profiles': list(merged.values())})
        self.file.parent.mkdir(parents=True, exist_ok=True)
        temp = self.file.with_suffix('.tmp')
        temp.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
        os.replace(temp, self.file)
        return result
