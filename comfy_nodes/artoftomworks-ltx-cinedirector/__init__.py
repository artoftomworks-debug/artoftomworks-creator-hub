"""Native LTX loader guard and local, portable model profiles."""

from functools import lru_cache
import json
from pathlib import Path
from urllib.parse import urlsplit

from aiohttp import web
import folder_paths
import nodes
import comfy.samplers
from server import PromptServer

from .profile_core import ProfileError, ProfileStore, basename, check_available, clean_bundle, clean_profile, extract_profile, model_key
from .director import ArtofTomworksLTXDirector, ArtofTomworksLTXSeedPair

WEB_DIRECTORY = './web'
HERE = Path(__file__).resolve().parent
BASE = '/artoftomworks/ltx25-profiles'


@lru_cache(maxsize=256)
def _ltx25_header(file, size, modified):
    try:
        with open(file, 'rb') as source:
            length = int.from_bytes(source.read(8), 'little')
            if not 2 <= length <= 16 * 1024**2 or length + 8 > size:
                return False
            header = json.loads(source.read(length))
        metadata = header.get('__metadata__', {})
        config = json.loads(metadata.get('config', '{}')).get('transformer', {})
        version = str(metadata.get('model_version', ''))
        architecture = str(metadata.get('modelspec.architecture', ''))
        if not (version.startswith('2.5') or 'ltx-video-2-5' in architecture):
            return False
        marker = next((key[:-len('adaln_single.emb.timestep_embedder.linear_1.bias')] for key in header if key.endswith('adaln_single.emb.timestep_embedder.linear_1.bias') and not any(part in key for part in ['audio_adaln','prompt_adaln','av_ca_'])), None)
        return marker is not None and marker+'audio_adaln_single.linear.weight' in header and config.get('in_channels') == 128 and config.get('cross_attention_adaln') is True and config.get('caption_channels') == 3840

    except (OSError, ValueError, TypeError, AttributeError, IndexError):
        return False


def is_ltx25(name):
    file = folder_paths.get_full_path('diffusion_models', name)
    if not file or not str(file).lower().endswith('.safetensors'):
        return False
    stat = Path(file).stat()
    return _ltx25_header(file, stat.st_size, stat.st_mtime_ns)


class ArtofTomworksLTXModelLoader(nodes.UNETLoader):
    @classmethod
    def INPUT_TYPES(cls):
        fields = nodes.UNETLoader.INPUT_TYPES()
        fields['required']['profile_model'] = ('STRING', {'default': '', 'multiline': False})
        return fields

    FUNCTION = 'load_ltx25'
    CATEGORY = 'ArtofTomworks/LTX'
    DESCRIPTION = 'Native LTX loader with explicit model/profile matching. Sampling and language changes do not reload this node.'

    @classmethod
    def VALIDATE_INPUTS(cls, unet_name, profile_model):
        if model_key(unet_name) != model_key(profile_model or 'not-ready'):
            return 'Select or save an LTX profile for this model before running. / Előbb válassz vagy ments LTX-profilt ehhez a modellhez.'
        if not is_ltx25(unet_name):
            return 'This file is not a verified native LTX safetensors model. / A fájl nem igazolt natív LTX 2.5-modell.'
        return True

    @classmethod
    def IS_CHANGED(cls, unet_name, weight_dtype, profile_model):
        file = folder_paths.get_full_path_or_raise('diffusion_models', unet_name)
        stat = Path(file).stat()
        return stat.st_size, stat.st_mtime_ns

    def load_ltx25(self, unet_name, weight_dtype, profile_model):
        valid = self.VALIDATE_INPUTS(unet_name, profile_model)
        if valid is not True:
            raise ValueError(valid)
        return super().load_unet(unet_name, weight_dtype)


NODE_CLASS_MAPPINGS = {'ArtofTomworksLTXModelLoader': ArtofTomworksLTXModelLoader, 'ArtofTomworksLTXDirector': ArtofTomworksLTXDirector, 'ArtofTomworksLTXSeedPair': ArtofTomworksLTXSeedPair}
NODE_DISPLAY_NAME_MAPPINGS = {'ArtofTomworksLTXModelLoader': 'ArtofTomworks · LTX Model & Profiles', 'ArtofTomworksLTXDirector': 'ArtofTomworks · LTX CineDirector Global'}


def catalog():
    cls=nodes.NODE_CLASS_MAPPINGS.get('VAELoaderKJ')
    preview=cls.INPUT_TYPES()['required']['vae_name'][0] if cls else []
    return {'models':folder_paths.get_filename_list('diffusion_models'),'clips':folder_paths.get_filename_list('text_encoders'),'vaes':nodes.VAELoader.vae_list(nodes.VAELoader),'preview_vaes':preview,'upscalers':folder_paths.get_filename_list('latent_upscale_models'),'loras':folder_paths.get_filename_list('loras'),'samplers':list(comfy.samplers.SAMPLER_NAMES)}


def store():
    return ProfileStore(Path(folder_paths.get_user_directory()) / 'default' / 'artoftomworks' / 'ltx25-profiles.json')


def bundled_profiles(available):
    raw = clean_bundle(json.loads((HERE / 'profiles.json').read_text(encoding='utf-8')))
    profiles = []
    for source in raw['profiles']:
        matches = [name for name in available['models'] if basename(name) == basename(source['model'])]
        for name in matches:
            profile = {**source, 'model': name}
            try:
                profiles.append(check_available(profile, available))
            except ProfileError:
                # Show unavailable exact profiles with a useful reason in the UI.
                profiles.append(profile)
    return profiles


def check_model(profile, available):
    profile = check_available(profile, available)
    if profile['model'] not in available['models']:
        matches = [name for name in available['models'] if basename(name) == basename(profile['model'])]
        if len(matches) == 1:
            profile['model'] = matches[0]
    if profile['model'] not in available['models'] or not is_ltx25(profile['model']):
        raise ProfileError('not_ltx25', profile['model'])
    return profile


def response_error(error):
    return web.json_response({'error': error.code, 'detail': error.detail}, status=400)


async def read_body(request):
    origin = request.headers.get('Origin')
    if origin and urlsplit(origin).netloc != request.host:
        raise web.HTTPForbidden(text='Cross-origin profile writes are not allowed.')
    if request.content_length is not None and request.content_length > 2 * 1024**2:
        raise web.HTTPRequestEntityTooLarge(max_size=2 * 1024**2, actual_size=request.content_length)
    body = await request.read()
    if len(body) > 2 * 1024**2:
        raise web.HTTPRequestEntityTooLarge(max_size=2 * 1024**2, actual_size=len(body))
    return json.loads(body)


@PromptServer.instance.routes.get(BASE + '/state')
async def profile_state(request):
    available = catalog()
    try:
        personal = store().read()['profiles']; warning = ''
    except (ProfileError, OSError, ValueError) as error:
        personal = []; warning = str(error)[:300]
    return web.json_response({'catalog': available, 'models': [{'name': name, 'ltx25': is_ltx25(name)} for name in available['models']], 'builtins': bundled_profiles(available), 'personal': personal, 'warning': warning})


@PromptServer.instance.routes.post(BASE + '/save')
async def save_profile(request):
    try:
        data = await read_body(request)
        profiles = data.get('profiles', [data.get('profile')])
        if not isinstance(profiles, list) or len(profiles) > 256:
            raise ProfileError('invalid_bundle')
        available = catalog()
        profiles = [check_model(clean_profile(profile), available) for profile in profiles]
        return web.json_response(store().save(profiles))
    except (ProfileError, KeyError, TypeError, json.JSONDecodeError) as error:
        return response_error(error if isinstance(error, ProfileError) else ProfileError('invalid_bundle'))


@PromptServer.instance.routes.post(BASE + '/import')
async def import_profile(request):
    try:
        data = await read_body(request); raw = data['data']; available = catalog(); source_model = None
        if isinstance(raw, dict) and raw.get('schema') == 'artoftomworks.ltx25-profiles':
            profiles = [check_model(p, available) for p in clean_bundle(raw)['profiles']]
        else:
            profile = extract_profile(raw)
            source_model = profile['model']
            target = data.get('model')
            if target:
                profile['source'] += ' / source model: ' + profile['model']
                profile['model'] = target
            profiles = [check_model(profile, available)]
        # Import is preview-only. The explicit Save action persists the result.
        return web.json_response({'schema': 'artoftomworks.ltx25-profiles', 'version': 1, 'profiles': profiles, 'source_model': source_model})
    except (ProfileError, KeyError, TypeError, json.JSONDecodeError) as error:
        return response_error(error if isinstance(error, ProfileError) else ProfileError('invalid_bundle'))
