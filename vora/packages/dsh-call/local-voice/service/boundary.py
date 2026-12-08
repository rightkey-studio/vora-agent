"""A commit owns an immutable prefix; every received suffix remains pending."""
from dataclasses import dataclass

SR=16000
TAIL=2560  # 160 ms acoustic tail belongs to the candidate prefix.
CHECKS=(5600,12800,24000)
TIMEOUT=40000


@dataclass(frozen=True)
class Candidate:
    version:int
    start:int
    end:int
    snapshot_end:int
    reason:str
    decode_start:int=0


class Boundary:
    def __init__(self):
        self.received=0
        self.committed=0
        self.active=False
        self.last_voice=0
        self.version=0
        self.check_index=0
        self.intervals=[]
        self.events=[]
        self.recognition_start=0

    def ingest(self,end,state,probability,positive):
        if end<=self.received:raise ValueError('Input sample offsets must increase')
        self.received=end
        speaking=state=='SPEAKING'
        if speaking and not self.active:
            self.active=True
            if self.committed==0:
                self.recognition_start=max(0,end-8000)
            else:
                self.recognition_start=self.committed
            self.events.append(dict(event='start',received=end,owned_start=self.committed))
        # A voice candidate invalidates old results before volume/start confirmation.
        if speaking or positive or probability>=.7:
            self.last_voice=end
            self.version+=1
            self.check_index=0

    def poll(self,state):
        if not self.active or state!='QUIET':return None
        silence=self.received-self.last_voice
        if silence>=TIMEOUT:
            reason='timeout'
        elif self.check_index<len(CHECKS) and silence>=CHECKS[self.check_index]:
            reason=f'model-{self.check_index}'
            self.check_index+=1
        else:return None
        # The deadline may occur after an undetected restart. It cannot own that restart.
        end=min(self.received,self.last_voice+TAIL)
        if end<=self.committed:return None
        return Candidate(self.version,self.committed,end,self.received,reason,self.recognition_start)

    def valid(self,candidate):
        return (self.active and candidate.version==self.version and
                candidate.start==self.committed and candidate.end<=self.received)

    def commit(self,candidate):
        if not self.valid(candidate):
            self.events.append(dict(event='stale_commit_rejected',candidate=candidate.__dict__,
                                    received=self.received,current_version=self.version))
            return False
        self.intervals.append(dict(start=candidate.start,end=candidate.end,
            decode_start=candidate.decode_start,
            committed_at=self.received,version=candidate.version,reason=candidate.reason))
        self.committed=candidate.end
        self.recognition_start=self.committed
        self.active=False
        self.check_index=0
        self.events.append(dict(event='commit',candidate=candidate.__dict__,
                                received=self.received,retained_samples=self.received-self.committed))
        self.assert_partition()
        return True

    def assert_partition(self):
        cursor=0
        for interval in self.intervals:
            if interval['start']!=cursor or interval['end']<=cursor:
                raise AssertionError('Missing, duplicate, or reordered owned input')
            cursor=interval['end']
            if not interval['start']<=interval['decode_start']<interval['end']:
                raise AssertionError('Recognizer view outside owned prefix')
        if cursor!=self.committed or cursor>self.received:
            raise AssertionError('Invalid received-input partition')
