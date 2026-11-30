---
title: "Image extraction was failing silently because the default model was blocked at the proxy"
description: "Conversion results contained none of the photos from the screenshot, even with asset extraction on. My first guesses about image capture and very tall screenshots were wrong. The server log showed every extraction call being rejected with a 403, because the default extraction model wasn't allowed for this server's key on the internal AI proxy."
translatedFrom: 2026-11-27T21:44:03.888Z
---

Not a single photo from the screenshot made it into the conversion result, even though asset extraction was on. At first I guessed that the capture hadn't fully loaded the images, or that the model couldn't read a very tall image.

It was neither. When I opened the server log, every extraction call had been rejected with a 403 from the start.

> Problem: Even with asset extraction on, extracted images weren't used, and the screen showed only an "extraction failed" summary.
> Cause: The default model used for extraction wasn't allowed for this server's key on the internal AI proxy.
> Result: I changed the default to an allowed GPT-family model and merged it. Converting again after the deploy, I confirmed extraction works. I didn't measure accuracy.

## Only a summary was left on screen

After a conversion finished, I opened the extraction tool entry in the agent events. All I could see was one line, "Asset extraction failed", and the input passed to the tool (five asset descriptions).

That's by design: a tool failure doesn't stop the whole conversion. When a provider error occurs, it's returned only as a tool error and the agent keeps going. So the output came out fine, just without the extracted images.

## Every initial hypothesis missed

I couldn't reproduce it locally. The local environment had no API key and no agent execution logs. So I read the code and formed hypotheses.

- The model never called the extraction tool at all.
- The detection response couldn't be read as JSON, resulting in an empty result.
- The full-page capture was so tall that it got downscaled inside the model, which missed the small images.

Around the same time, I also changed things so only the image sent to the model is downscaled while asset crops use the original resolution. That work was meant to reduce tokens and had nothing to do with this symptom.

## The cause was right there in the server log

The original exception behind the on-screen summary was only in the backend log. At first I searched `docker compose logs backend` and found nothing. Another project's backend container was also running on the server. When I specified the container directly and searched 24 hours of logs, it showed up immediately.

```text
Asset extraction failed: Error code: 403 - {'type': 'model_blocked', ...
  'message': "Model '<Gemini-family model>' is not allowed for virtual key '<server key name>'"
  ... 'error_type': 'policy_model_blocked'}
```

The above is a simplified excerpt. The request the extraction code (`_locate_asset_batch_openai`) sent to the proxy was rejected by policy. There was one such rejection in the 24 hours of logs; the multiple lines are from the attached traceback.

## Changing the default to an allowed model

The extraction model can be changed with an environment variable, and the default is used when no value is set. That default was the blocked model. There were two options: ask the proxy admin to allow that model for this key, or switch to a model this key could already use. This time I chose the second.

```diff
 ASSET_EXTRACTION_OPENAI_MODEL = os.environ.get(
-    "ASSET_EXTRACTION_OPENAI_MODEL", "<Gemini-family model>"
+    "ASSET_EXTRACTION_OPENAI_MODEL", "<GPT-family model>"
 )
```

I also fixed the two places in the README that described the default. Setting the same variable in the server's `.env` lets you test right away without waiting for a deploy. But editing only `.env` doesn't take effect; the container has to be recreated.

## Results and what I still don't know

All 703 backend tests passed, and the type check had 0 errors. The change was merged.

After the deploy, converting again the same way, the extracted images were used this time. That's a visual check; I didn't measure figures like how many out of how many it got right. I couldn't measure the accuracy of the box coordinates either.

I didn't check whether the label planning model, which uses the same default, has the same problem. When a call fails in the label step, it only logs a warning and keeps the original, so it doesn't show up on screen.

---

*This post was originally published on Velog on 2026-11-24. Original (Korean): [이미지 추출이 조용히 실패하던 이유는 기본 모델이 프록시에서 막혀 있어서였어요](https://velog.io/@du-log/asset-extraction-silently-failed-blocked-default-model)*
