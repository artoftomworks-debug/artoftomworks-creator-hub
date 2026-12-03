"""Portable H3 first/last-frame profiles. No model loading or network requests."""

import copy
import json
import math
import os
from pathlib import Path

SCHEMA = 'artoftomworks.h3-profiles'
TASK = 'h3-first-last'
FIELDS = ('weight_dtype', 'clip_name', 'clip_device', 'video_vae', 'audio_vae', 'steps', 'cfg', 'sampler', 'scheduler', 'denoise', 'attention')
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


def clean_profile(raw):
    if not isinstance(raw, dict) or raw.get('task') != TASK:
        raise ProfileError('wrong_branch')
    model_key(raw.get('model'))
    values = raw.get('values')
    if not isinstance(values, dict) or any(k not in values for k in FIELDS):
        raise ProfileError('incomplete_profile')
    result = {}
    for key in FIELDS:
        value = values[key]
        if key in {'steps', 'cfg', 'denoise'}:
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                raise ProfileError('invalid_value', key)
            lower, upper = {'steps': (1, 1000), 'cfg': (0, 100), 'denoise': (.01, 1)}[key]
            if not lower <= value <= upper or key == 'steps' and not isinstance(value, int):
                raise ProfileError('invalid_value', key)
        elif not isinstance(value, str) or not value.strip() or len(value) > 1000 or '\x00' in value:
            raise ProfileError('invalid_value', key)
        result[key] = value
    if result['weight_dtype'] not in WEIGHTS or result['clip_device'] not in {'default', 'cpu'} or result['attention'] not in ATTENTION:
        raise ProfileError('invalid_value', 'loader/attention')
    rows = raw.get('loras', [])
    if not isinstance(rows, list) or len(rows) > 24:
        raise ProfileError('invalid_loras')
    loras = []
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get('lora'), str) or not row['lora'] or len(row['lora']) > 1000 or not isinstance(row.get('on'), bool):
            raise ProfileError('invalid_loras')
        value = {'lora': row['lora'], 'on': row['on']}
        for key in ['strength', 'strengthTwo']:
            if key == 'strengthTwo' and row.get(key) is None:
                continue
            number = row.get(key)
            if isinstance(number, bool) or not isinstance(number, (int, float)) or not math.isfinite(number) or abs(number) > 4:
                raise ProfileError('invalid_loras')
            value[key] = number
        loras.append(value)
    return {'model': raw['model'], 'task': TASK, 'name': str(raw.get('name') or raw['model'])[:200], 'values': result, 'loras': loras, 'source': str(raw.get('source') or 'User profile')[:300]}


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
    required = {'clip_name': 'clips', 'video_vae': 'vaes', 'audio_vae': 'vaes', 'sampler': 'samplers', 'scheduler': 'schedulers', 'attention': 'attention'}
    values = copy.deepcopy(profile['values'])
    for field, group in required.items():
        choices = catalog.get(group, [])
        if values[field] not in choices:
            # Components can live in another subfolder on a recipient's machine.
            matches = [name for name in choices if basename(name) == basename(values[field])]
            if field in {'clip_name', 'video_vae', 'audio_vae'} and len(matches) == 1:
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


UI_FIELDS = {
    'UNETLoader': ['unet_name', 'weight_dtype'],
    'ArtofTomworksH3ModelLoader': ['unet_name', 'weight_dtype', 'profile_model'],
    'CLIPLoader': ['clip_name', 'type', 'device'],
    'VAELoader': ['vae_name'],
    'BasicScheduler': ['scheduler', 'steps', 'denoise'],
    'KSamplerSelect': ['sampler_name'],
    'CFGGuider': ['cfg'],
    'ModelAttentionBackend': ['attention'],
    'PrimitiveInt': ['value'], 'PrimitiveFloat': ['value'],
    'PrimitiveString': ['value'], 'PrimitiveStringMultiline': ['value'],
}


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
    graph = api_graph(raw)
    if len(graph) > 2000:
        raise ProfileError('invalid_graph')
    def one(kind):
        found = [(key, n) for key, n in graph.items() if n.get('class_type') in kind]
        if len(found) != 1:
            raise ProfileError('unsupported_graph', ', '.join(kind))
        return found[0]
    def scalar(value, seen=None):
        if not isinstance(value, list):
            return value
        seen = set() if seen is None else seen
        if len(value) != 2 or str(value[0]) in seen or len(seen) > 20:
            raise ProfileError('unsupported_graph', 'scalar link')
        seen.add(str(value[0])); node = graph.get(str(value[0]), {})
        if node.get('class_type') not in {'PrimitiveInt', 'PrimitiveFloat', 'PrimitiveString', 'PrimitiveStringMultiline'}:
            raise ProfileError('unsupported_graph', 'linked sampling value')
        return scalar(node['inputs']['value'], seen)
    def from_link(link, kinds):
        if not isinstance(link, list) or len(link) != 2:
            raise ProfileError('unsupported_graph', 'missing connection')
        node = graph.get(str(link[0]), {})
        if node.get('class_type') not in kinds:
            raise ProfileError('unsupported_graph', ', '.join(kinds))
        return node['inputs']
    _, h3 = one({'MiniMaxH3ImageToVideo'})
    if any(n.get('class_type') in {'MiniMaxH3ReferenceToVideo', 'LTXVConditioning'} for n in graph.values()):
        raise ProfileError('wrong_branch')
    _, sampler = one({'SamplerCustomAdvanced'})
    scheduler = from_link(sampler['inputs'].get('sigmas'), {'BasicScheduler'})
    sampler_choice = from_link(sampler['inputs'].get('sampler'), {'KSamplerSelect'})
    guider = from_link(sampler['inputs'].get('guider'), {'BasicGuider', 'CFGGuider'})
    _, unet = one({'UNETLoader', 'ArtofTomworksH3ModelLoader'})
    _, clip = one({'CLIPLoader'})
    if scalar(clip['inputs'].get('type')) != 'minimax':
        raise ProfileError('wrong_branch')
    video_vae = from_link(h3['inputs'].get('vae'), {'VAELoader'})
    _, audio_decode = one({'VAEDecodeAudio'})
    audio_vae = from_link(audio_decode['inputs'].get('vae'), {'VAELoader'})
    allowed = {'UNETLoader', 'ArtofTomworksH3ModelLoader', 'Power Lora Loader (rgthree)', 'LoraLoader', 'LoraLoaderModelOnly', 'ModelAttentionBackend', 'MiniMaxLowVRAMAttention', 'MiniMaxChunkFeedForward', 'ModelPreviewOverrideKJ', 'CreatorHubLivePreview'}
    chain = guider.get('model'); seen = set(); loras = []; attention = 'pytorch attention'
    while isinstance(chain, list):
        key = str(chain[0])
        if key in seen:
            raise ProfileError('invalid_graph')
        seen.add(key); node = graph.get(key, {}); kind = node.get('class_type'); inputs = node.get('inputs', {})
        if kind not in allowed:
            raise ProfileError('unsupported_patch', kind)
        if kind == 'ModelAttentionBackend':
            attention = scalar(inputs.get('attention'))
        if kind == 'Power Lora Loader (rgthree)':
            for row in inputs.values():
                if isinstance(row, dict) and isinstance(row.get('lora'), str):
                    loras.append({**row, 'on': bool(row.get('on')) and inputs.get('toggle_all') is not False})
        if kind in {'LoraLoader', 'LoraLoaderModelOnly'}:
            strength = scalar(inputs.get('strength_model')); clip_strength = scalar(inputs.get('strength_clip', strength))
            loras.append({'lora': scalar(inputs.get('lora_name')), 'on': bool(strength or clip_strength), 'strength': strength, 'strengthTwo': clip_strength})
        chain = inputs.get('model')
    if not seen or graph[next(iter(seen))].get('class_type') is None:
        raise ProfileError('unsupported_graph')
    values = {key: scalar(value) for key, value in {
        'weight_dtype': unet['inputs'].get('weight_dtype', 'default'), 'clip_name': clip['inputs'].get('clip_name'), 'clip_device': clip['inputs'].get('device', 'default'),
        'video_vae': video_vae.get('vae_name'), 'audio_vae': audio_vae.get('vae_name'),
        'steps': scheduler.get('steps'), 'cfg': guider.get('cfg', 1), 'sampler': sampler_choice.get('sampler_name'),
        'scheduler': scheduler.get('scheduler'), 'denoise': scheduler.get('denoise'), 'attention': attention}.items()}
    return clean_profile({'model': scalar(unet['inputs'].get('unet_name')), 'task': TASK, 'values': values, 'loras': list(reversed(loras)), 'source': 'Imported native H3 first/last-frame workflow'})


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
