from pathlib import Path
import json, subprocess, wave

here = Path(__file__).resolve().parent
build = here / 'build'
voice = build / 'voice'
voice.mkdir(parents=True, exist_ok=True)
plan = json.loads((here / 'plan.json').read_text())
def duration(path):
    with wave.open(str(path), 'rb') as wav:
        return wav.getnframes() / wav.getframerate()
for scene in plan['scenes']:
    sources = []
    for n, sentence in enumerate(scene['sentences']):
        stem = f"{scene['id']}-{n}"
        text = voice / (stem + '.txt')
        text.write_text(sentence, encoding='utf-8')
        tmp = voice / (stem + '.original.wav')
        subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
                        f'flite=textfile=build/voice/{stem}.txt:voice=slt','-ar','48000','-ac','1',str(tmp)], cwd=here, check=True)
        sources.append((stem,tmp))
    length = sum(duration(tmp) for _,tmp in sources)
    budget = scene['minSeconds'] - .85 - .25*len(sources)
    # Cap clip tempo changes to a modest range; scene minima remain as approved.
    pace = max(1.0, min(1.18, length / budget))
    for stem,tmp in sources:
        dst = voice / (stem + '.wav')
        subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-i',str(tmp),
                        '-af',f'atempo={pace:.5f}','-ar','48000','-ac','1',str(dst)], cwd=here,check=True)
    print(scene['id'],f'{length:.2f}s',f'atempo {pace:.3f}')
