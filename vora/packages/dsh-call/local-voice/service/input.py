import base64
import queue
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict
import numpy as np
import sherpa_onnx
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams
from pipecat.audio.turn.smart_turn.local_smart_turn_v3 import LocalSmartTurnAnalyzerV3
from boundary import Boundary
from transcription import FinalTranscriber

SR = 16000

class VAD(SileroVADAnalyzer):
    probability = 0.
    def voice_confidence(self, buffer):
        self.probability = float(np.asarray(super().voice_confidence(buffer)).reshape(-1)[0])
        return self.probability

def run(root, commands, emit, state):
    model_path = root / 'models/asr'
    def recognizer():
        return sherpa_onnx.OnlineRecognizer.from_paraformer(tokens=str(model_path/'tokens.txt'), encoder=str(model_path/'encoder.int8.onnx'), decoder=str(model_path/'decoder.int8.onnx'), num_threads=2, provider='cpu', enable_endpoint_detection=False)
    live, final = recognizer(), FinalTranscriber(root)
    vad = VAD(sample_rate=SR, params=VADParams(start_secs=.08))
    vad.set_sample_rate(SR)
    turn = LocalSmartTurnAnalyzerV3(sample_rate=SR, cpu_count=1)
    boundary, audio, base = Boundary(), np.empty(0, dtype=np.float32), 0
    stream = live.create_stream()
    pending, previous, input_id, first_view, flushing = None, '', 0, False, False
    pool = ThreadPoolExecutor(max_workers=1)
    def finalize(candidate):
        samples=audio[candidate.start-base:candidate.end-base].copy()
        return ('final',candidate,pool.submit(final.transcribe,samples,candidate.decode_start-candidate.start))
    def refresh(start, end):
        nonlocal previous
        stream.accept_waveform(SR, audio[max(0,start-base):end-base])
        while live.is_ready(stream): live.decode_stream(stream)
        text = live.get_result(stream)
        if boundary.active and text != previous:
            input_event(type='partial', id=input_id, text=text); previous=text
    emit(type='ready')
    vad_state='QUIET';epoch=0
    def input_event(**event):emit(epoch=epoch,**event)
    try:
        while not state.closed:
            try: command = commands.get(timeout=.02)
            except queue.Empty: command=None
            if command:
                if command['type']=='audio':
                    if command.get('epoch',0)!=epoch:continue
                    chunk=np.frombuffer(base64.b64decode(command['audio'],validate=True),dtype='<i2').astype(np.float32)/32768
                    if len(chunk)!=320: raise ValueError('Input requires 20 ms 16 kHz mono PCM16 frames')
                    start=boundary.received; end=start+len(chunk)
                    audio=np.concatenate((audio,chunk))
                    was_active=boundary.active
                    vad_state=vad._run_analyzer((chunk*32767).astype('<i2').tobytes()).name
                    boundary.ingest(end,vad_state,vad.probability,bool(vad.probability>=.7 and vad._prev_volume>=.6))
                    if boundary.active and not was_active:
                        input_id+=1; input_event(type='speech_start',id=input_id)
                    if boundary.active and boundary.committed==0 and not first_view:
                        first_view=True;stream=live.create_stream();start=boundary.recognition_start
                    refresh(start,end)
                    if len(audio)>SR*120: raise ValueError('本轮语音超过两分钟，请分段表达')
                elif command['type']=='mute':
                    epoch=command.get('epoch',epoch+1)
                    # Muting ends ownership of the old input epoch; pending results cannot revive it.
                    pending=None; flushing=False; boundary=Boundary();audio=np.empty(0,dtype=np.float32);base=0
                    stream=live.create_stream();first_view=False;previous=''
                    vad._model.reset_states();vad_state='QUIET'
                    input_event(type='input_reset')
                elif command['type']=='flush':
                    flushing=command.get('epoch',epoch)==epoch
            if pending and pending[2].done() and commands.empty():
                kind,candidate,future=pending;pending=None;result=future.result()
                if boundary.valid(candidate):
                    if kind=='turn' and result['prediction']:
                        pending=finalize(candidate)
                    elif kind=='final' and boundary.commit(candidate):
                        input_event(type='final',id=input_id,**result,boundary=asdict(candidate),received=boundary.received)
                        audio=audio[candidate.end-base:];base=candidate.end
                        stream=live.create_stream();previous='';refresh(base,boundary.received)
                        boundary.events=boundary.events[-8:]
            if pending is None:
                candidate=boundary.poll(vad_state)
                if candidate:
                    if candidate.reason=='timeout':
                        pending=finalize(candidate)
                    else:
                        data=audio[max(0,candidate.start-base):candidate.snapshot_end-base].copy()
                        pending=('turn',candidate,pool.submit(turn._predict_endpoint,data))
            if flushing and pending is None and commands.empty():
                flushing=False
                input_event(type='flushed',received=boundary.received,committed=boundary.committed,active=boundary.active)
            if not boundary.active and pending is None and len(audio)>SR*10:
                audio=audio[-8000:];base=0;boundary=Boundary();boundary.received=len(audio)
                stream=live.create_stream();stream.accept_waveform(SR,audio);first_view=False;previous=''
    finally:
        pool.shutdown(wait=True,cancel_futures=True)
        vad._executor.shutdown(wait=True)
