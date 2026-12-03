"""Local shot planning for the native LTX 2.5 two-stage workflow."""

import math
import json
from pathlib import Path

LOCALES = json.loads((Path(__file__).parent / 'web/locales.json').read_text(encoding='utf-8'))

def option_values(group):
    return list(dict.fromkeys(value for row in LOCALES.values() for value in row['options'][group].values()))

def canonical(group, value):
    for row in LOCALES.values():
        for key, label in row['options'][group].items():
            if value == label or value == key:
                return key
    raise ValueError('Unknown director option: ' + str(value))


CAMERAS = {
    "From my prompt": "",
    "Locked camera": "Locked-off tripod shot. The camera remains stationary.",
    "Dolly in": "One continuous {pace} camera dolly forward toward the main subject, with natural perspective and parallax.",
    "Dolly out": "One continuous {pace} camera dolly backward, gradually revealing the surroundings.",
    "Slide left": "One continuous {pace} lateral camera slide to the left, with natural background parallax.",
    "Slide right": "One continuous {pace} lateral camera slide to the right, with natural background parallax.",
    "Gentle orbit left": "A small {pace} camera arc to the left around the main subject; avoid a full orbit.",
    "Gentle orbit right": "A small {pace} camera arc to the right around the main subject; avoid a full orbit.",
    "Tilt up": "One continuous {pace} upward camera tilt, keeping the scene geometry coherent.",
}
CAMERAS.update({
    "Drone rise": "A continuous {pace} aerial crane-up: the drone gains height, revealing the surrounding environment and horizon while the camera keeps the main subject readable.",
    "Drone forward flight": "A continuous {pace} low-altitude drone flight forward over the environment, with believable ground parallax and a level horizon.",
    "Drone orbit": "A continuous {pace} wide aerial arc around the main subject, showing its surroundings; avoid a full revolution or abrupt direction changes.",
    "Drone descent": "A continuous {pace} aerial descent toward the main subject, with a level horizon and a controlled, gentle approach.",
})
PACES = {"Very slow": "very slow and restrained", "Slow": "slow and smooth", "Natural": "steady, moderate-speed"}
MOTIONS = {
    "From my prompt": "",
    "Subtle living scene": "Subject motion is restrained and lifelike, with small natural movements. Background movement is gentle and physically coherent.",
    "Natural action": "The described action unfolds with natural timing, believable weight and coherent body movement.",
    "Loop-friendly": "Use small cyclical movements that can return naturally toward the opening pose. Keep the composition and exposure steady.",
}
SIZES = {"Quick - 768 long edge": 768, "Balanced - 1024 long edge": 1024, "Detail - 1344 long edge": 1344}


def shot_plan(image_width, image_height, prompt, duration_seconds, resolution, camera, camera_speed,
              subject_motion, preserve_appearance, audio, custom_width=1024, custom_height=576, language='EN', frame_rate=24):
    camera = canonical('camera', camera)
    camera_speed = canonical('pace', camera_speed)
    subject_motion = canonical('motion', subject_motion)
    resolution = canonical('size', resolution)
    ui = LOCALES.get(language, LOCALES['EN'])
    if not prompt.strip():
        raise ValueError("Write a scene description in the Director prompt before starting.")
    if image_width < 1 or image_height < 1:
        raise ValueError("The starting image has no usable dimensions.")
    if not math.isfinite(duration_seconds) or not 2 <= duration_seconds <= 15:
        raise ValueError("Choose a duration between 2 and 15 seconds.")
    if resolution == "Custom dimensions":
        width, height = int(custom_width), int(custom_height)
        if min(width, height) < 256 or max(width, height) > 2048 or width % 64 or height % 64:
            raise ValueError("Custom dimensions must be 256-2048 pixels and divisible by 64.")
    else:
        edge = SIZES[resolution]
        scale = edge / max(image_width, image_height)
        width = max(256, int(math.floor(image_width * scale / 64 + .5)) * 64)
        height = max(256, int(math.floor(image_height * scale / 64 + .5)) * 64)
        if min(image_width, image_height) / max(image_width, image_height) < 1 / 3:
            raise ValueError("This image is unusually narrow. Crop it to a ratio within 3:1, or use Custom dimensions deliberately.")
    if frame_rate not in (24,25,30):
        raise ValueError('Choose 24, 25 or 30 fps.')
    requested_frames = math.ceil(duration_seconds * frame_rate)
    frames = max(9, math.ceil((requested_frames - 1) / 8) * 8 + 1)
    lines = [prompt.strip(), "One continuous shot, without cuts."]
    camera_text = CAMERAS[camera]
    if camera_text:
        lines.append(camera_text.format(pace=PACES[camera_speed]))
    if MOTIONS[subject_motion]:
        lines.append(MOTIONS[subject_motion])
    if preserve_appearance:
        lines.append("Preserve the main subject's identity, solid objects and scene layout while allowing the intended movement of people, water, vegetation and clouds. Keep exposure consistent.")
    if audio.strip():
        lines.append("Audio: " + audio.strip())
    actual = frames / frame_rate
    orientation = "landscape" if width > height else "portrait" if height > width else "square"
    report = (f"ArtofTomworks LTX CineDirector Global 1.0\n"
              f"{ui['imageTitle']}: {image_width} x {image_height} | {ui['resolution']}: {width} x {height}\n"
              f"{ui['duration']}: {duration_seconds:g} s → {actual:.3f} s | {frames} frames / {frame_rate:g} fps\n"
              f"{ui['camera']}: {ui['options']['camera'][camera]} | {ui['cameraSpeed']}: {ui['options']['pace'][camera_speed]}\n"
              f"{ui['motion']}: {ui['options']['motion'][subject_motion]}")
    return width, height, width // 2, height // 2, frames, float(frame_rate), "\n".join(lines), report + f"\n{ui['baseSize']}: {width // 2} x {height // 2} → {width} x {height}"


class ArtofTomworksLTXDirector:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "first_frame": ("IMAGE",),
            "prompt": ("STRING", {"multiline": True, "default": ""}),
            "duration_seconds": ("FLOAT", {"default": 5, "min": 2, "max": 15, "step": .5}),
            "resolution": (option_values('size'), {"default": "Balanced - 1024 long edge"}),
            "camera": (option_values('camera'), {"default": "Locked camera"}),
            "camera_speed": (option_values('pace'), {"default": "Slow"}),
            "subject_motion": (option_values('motion'), {"default": "Natural action"}),
            "preserve_appearance": ("BOOLEAN", {"default": True}),
            "audio": ("STRING", {"default": ""}),
            "custom_width": ("INT", {"default": 1024, "min": 256, "max": 2048, "step": 64, "advanced": True}),
            "custom_height": ("INT", {"default": 576, "min": 256, "max": 2048, "step": 64, "advanced": True}),
            "language": (list(LOCALES), {"default": "HU"}),
            "frame_rate": ([24,25,30], {"default":24}),
        }}

    RETURN_TYPES = ("INT", "INT", "INT", "INT", "INT", "FLOAT", "STRING", "STRING")
    RETURN_NAMES = ("width", "height", "base_width", "base_height", "frames", "fps", "video_prompt", "shot_report")
    FUNCTION = "plan"
    CATEGORY = "ArtofTomworks/LTX"
    DESCRIPTION = "Source-aware size, honest LTX timing and editable camera prompt guidance. No additional model or inference pass."

    @classmethod
    def VALIDATE_INPUTS(cls, prompt, **kwargs):
        return True if isinstance(prompt,str) and prompt.strip() else "Write your scene in the Director before running. / Írd be a jelenetet a rendező paneljébe."

    def plan(self, first_frame, **settings):
        return shot_plan(first_frame.shape[2], first_frame.shape[1], **settings)



class ArtofTomworksLTXSeedPair:
    @classmethod
    def INPUT_TYPES(cls):
        return {'required':{'seed':('INT',{'default':1,'min':0,'max':2**53-1,'control_after_generate':True})}}
    RETURN_TYPES=('INT','INT')
    RETURN_NAMES=('base_seed','refine_seed')
    FUNCTION='pair'
    CATEGORY='ArtofTomworks/LTX'
    def pair(self,seed):
        return seed,(seed+41)%(2**53)
