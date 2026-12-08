"""Final utterance decoding, independent of streaming chunk alignment."""
import re
import numpy as np
import sherpa_onnx


def critical_signature(text):
    english = re.findall(r"\b(?:don't|do\s+not|never|not)\b", text.lower())
    text = re.sub(r'\s+', '', text.lower())
    return (
        re.findall(r'不要|不需要|没有|别|不|没|未', text) + english,
        re.findall(r'[零〇一二两三四五六七八九十百千万亿幺0-9]+(?:点[零〇一二两三四五六七八九十0-9]*)?半?', text),
        re.findall(r'不对|不是|改成|应该|更正|说错|actually|instead', text),
    )


class FinalTranscriber:
    def __init__(self, root):
        path = root / 'models/sensevoice'
        self.model = sherpa_onnx.OfflineRecognizer.from_sense_voice(
            model=str(path/'model.int8.onnx'), tokens=str(path/'tokens.txt'),
            num_threads=2, language='auto', use_itn=False, provider='cpu')
        streaming = root / 'models/asr'
        self.verifier = sherpa_onnx.OnlineRecognizer.from_paraformer(
            tokens=str(streaming/'tokens.txt'), encoder=str(streaming/'encoder.int8.onnx'),
            decoder=str(streaming/'decoder.int8.onnx'), num_threads=2,
            provider='cpu', enable_endpoint_detection=False)

    def decode(self, samples):
        stream = self.model.create_stream()
        stream.accept_waveform(16000, samples)
        self.model.decode_stream(stream)
        return stream.result.text.strip()

    def transcribe(self, prefix, offset):
        text = self.decode(prefix[offset:])
        # Check frame rounding and leading-context sensitivity without removing more speech.
        # Compare the same utterance: older owned audio can contain a wake phrase or playback.
        # Ownership still retains that audio; it does not make it part of this recognition view.
        earliest = max(0, offset - 8000)
        complete = self.decode(prefix[earliest:]) if earliest != offset else text
        offsets = sorted({earliest, (earliest + offset) // 640 * 320, max(0, offset - 320), offset})
        views = []
        for start in offsets:
            stream = self.verifier.create_stream()
            stream.accept_waveform(16000, prefix[start:])
            stream.accept_waveform(16000, np.zeros(9600, dtype=np.float32))
            stream.set_option('is_final', '1'); stream.input_finished()
            while self.verifier.is_ready(stream): self.verifier.decode_stream(stream)
            views.append(dict(start=start, text=self.verifier.get_result(stream)))
        alternatives = list(dict.fromkeys([text, complete, *(view['text'] for view in views)]))
        return dict(text=text, alternatives=alternatives,
                    uncertain=any(critical_signature(text) != critical_signature(other) for other in alternatives),
                    verification_start=earliest, verification_views=views)
