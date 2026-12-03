# From First Shot to Finished Film in Creator Hub 0.18.0

A paper boat leaves the shore. A wave lifts it. A lighthouse catches it in a sweep of amber light.

Those could be three unrelated clips. Give each new shot a starting point in the previous one, then carry the same surf beneath the whole scene, and they begin to feel like one film. In this guide, you’ll make that short sequence and export it as a single MP4 in Creator Hub.

## Before you start

Extract the Creator Hub 0.18.0 Windows x64 archive and run **START_CREATOR_HUB.cmd**. Connect your local ComfyUI installation and use a video model you’ve already set up. The walkthrough starts with one completed image-to-video shot. You can also use three finished clips to practice editing and sound while you get video generation set up.

## 1. Continue from the finished shot

Start with a wide shot of an ivory paper boat floating beside a dark, rocky shore at blue hour. A short shot of about five seconds works well for this exercise.

When it finishes, open **Plan part 2** beside the result. Creator Hub prepares a starting frame from the previous shot. In the prompt, describe the change you want to see while keeping the boat, time of day and lighting consistent.

> The same ivory paper boat rises gently on a small incoming wave, then drifts away from the rocks. Keep the low camera angle and deep blue evening light. A faint amber reflection begins to appear on the water.

Choose **Start part 2** when the plan looks right. Use **Load plan for editing** if you want to adjust the generation settings before you start. Repeat from the second shot for **Part 3**.

> The same paper boat drifts through a broad amber reflection as the lighthouse beam passes across the water. Keep the waves gentle and let the camera hold on the boat as the light moves past.

Watch the last second of one shot and the first second of the next. If the boat changes shape or the camera jumps, adjust that continuation before building the film. Keeping the same camera angle in the first two shots makes it easier to see what the continuation preserved.

## 2. Bring the three shots into Film

Choose the versions you want in the scene sequence and click **Scene sequence to film**. If you’re working from individual results, use **Add to film** on each finished clip in the order you want.

Click **Open film** and check that all three shots appear in order. Select **Make first cut**, then **Preview full film**. With Ollama running and a local vision-capable model available, the first cut can suggest a dissolve at a shot boundary. Straight cuts are the fallback. For this example, keep a straight cut where the boat rides the same wave, and try a short dissolve where the lighthouse changes the mood.

## 3. Give the sequence one sound

Imagine the first shot has a busy rush of water, the second has wind noise, and the third is quiet. Start with one soft surf track so the shots feel as if they were recorded on the same shore.

1. Choose **Replace audio throughout the film**. To keep the original sound on the third shot, select only the first two shots and use the audio replacement control in the selection toolbar. In the 0.18.0 English interface that button reads **Voice Swap**. The resulting panel is titled **Replace audio – selected shots**.
2. Choose **Ambient sound**, then **Sound library**, and select **Waves on the shore**.
3. Click **Preview with picture**. Listen across both cuts and lower the track if the surf draws attention away from the image.
4. Click **Apply as audio track** when it sounds right.

Use **Check audio** if you hear a sudden drop or jump and want help locating it. If an original sound matters to the scene, such as a gull calling in the last clip, replace audio only on the shots that need it.

## 4. Export and check the MP4

Play the full film once more with the applied sound. Watch both shot boundaries and listen through the last second. Click **Export film** and wait for the export to finish. Use the export panel to see the output folder, and the download link to save a copy where you want it.

Open the exported MP4 and check that it contains all three shots and the soundtrack you heard in the preview. If you want to make a change, return to Film, adjust the cut or track, and export again. The original clips remain available in History.

## When to use Scene DNA

Use **Scene DNA** if you want to plan shot descriptions, prompts and starting images for several shots before generating. When the plan is ready, send it to the Hub. For a discovery-led scene like this one, you can start with one good clip and decide what happens in the next shot as you go.

Try the exercise with a subject you already like. Give it three beats: arrival, a small change, and a final image. Put those shots in Film and see what one carefully chosen sound does for the sequence.
