"""Owned offline workers. Stdout carries protocol messages only."""
import sys
import json
import base64
import queue
import re
import threading
from pathlib import Path
from types import SimpleNamespace

protocol=sys.stdout
sys.stdout=sys.stderr
mode,root=sys.argv[1],Path(sys.argv[2])
sys.path.insert(0,str(root/'source'))
commands=queue.Queue(maxsize=200)
state=SimpleNamespace(closed=False,generation=None)
lock=threading.Lock()
def emit(**event):
    with lock:
        protocol.write(json.dumps(event,ensure_ascii=False)+'\n');protocol.flush()
def read():
    try:
        for line in sys.stdin:
            if len(line)>1048576: raise ValueError('Command too large')
            value=json.loads(line)
            if value['type']=='cancel': state.generation=value.get('id');continue
            if value['type'] in ('generate','speak'): state.generation=value['id']
            commands.put_nowait(value)
    except Exception as error: emit(type='error',message=str(error))
    finally: state.closed=True
threading.Thread(target=read,daemon=True).start()

def main():
    if mode=='input':
        from input import run
        return run(root,commands,emit,state)
    import numpy as np
    import mlx.core as mx
    mx.set_cache_limit(256*1024**2)
    if mode=='brain':
        from mlx_lm import load, stream_generate
        from mlx_lm.sample_utils import make_sampler
        model,tokenizer=load(str(root/'models/qwen'))
    elif mode=='tts':
        import soundfile as sf
        import soxr
        from voxweft.core.generate import VoxCPM2Pipeline
        model=VoxCPM2Pipeline(str(root/'models/vox'),inference_timesteps=4,quantize_lm=4)
        audio,sr=sf.read(str(root/'models/reference-eva-vivi.wav'),dtype='float32')
        if audio.ndim>1:audio=audio.mean(axis=1)
        if sr!=16000:audio=soxr.resample(audio,sr,16000)
        reference=model.encode_reference(audio[:160000])
    else:raise ValueError('Unknown worker')
    emit(type='ready')
    while not state.closed:
        try:command=commands.get(timeout=.1)
        except queue.Empty:continue
        identity=command.get('id')
        if identity!=state.generation:continue
        if mode=='brain':
            rendered=tokenizer.apply_chat_template(command['messages'],tokenize=True,add_generation_prompt=True,enable_thinking=False)
            if len(rendered)>8192:raise ValueError('本地语音上下文超过预算')
            text=''
            for part in stream_generate(model,tokenizer,rendered,max_tokens=320,sampler=make_sampler(temp=.4,top_p=.9)):
                if identity!=state.generation or state.closed:break
                text+=part.text
            if identity==state.generation and not state.closed:emit(type='result',id=identity,text=text)
        else:
            segments = re.findall(r'[^。！？；\n]{1,60}[。！？；\n]?', command['text'])
            for segment in segments:
                if identity!=state.generation or state.closed:break
                for audio,_ in model.generate_streaming(segment,ref_latents=reference,temperature=1.0,cfg_value=2.0,max_patches=200,warmup_patches=0,fade_in_ms=8):
                    if identity!=state.generation or state.closed:break
                    emit(type='audio',id=identity,audio=base64.b64encode(np.asarray(audio,dtype='<f4').tobytes()).decode())
            if identity==state.generation and not state.closed:emit(type='done',id=identity)
        mx.clear_cache()
try:main()
except Exception as error:
    import traceback
    traceback.print_exc(file=sys.stderr)
    emit(type='error',message=str(error))
    sys.exit(1)
