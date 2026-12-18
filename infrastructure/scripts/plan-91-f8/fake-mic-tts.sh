#!/bin/bash
# tts.sh word out.wav  — Finn, 16k 16-bit mono WAV
# needs AZURE_SPEECH_KEY in the environment (set -a; . infrastructure/.env.dev; set +a)
curl -s -X POST "https://norwayeast.tts.speech.microsoft.com/cognitiveservices/v1" \
 -H "Ocp-Apim-Subscription-Key: $AZURE_SPEECH_KEY" -H "Content-Type: application/ssml+xml" \
 -H "X-Microsoft-OutputFormat: riff-16khz-16bit-mono-pcm" \
 --data "<speak version='1.0' xml:lang='nb-NO'><voice name='nb-NO-FinnNeural'>$1</voice></speak>" -o "$2"
