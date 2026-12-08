"""Regression checks for protected pixels, alpha, range limits and failure paths."""
import copy
import tempfile
import unittest
from pathlib import Path
from PIL import Image
from color_correct import run, select, sample


class CorrectionTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root/'source'
        (self.source/'actions').mkdir(parents=True)
        self.profile = {'frame_size':[16,16], 'reference':'actions/idle.png', 'max_shift':16,'headroom':16,
            'selection':{'min_y':0,'ranges':[[181,255],[136,255],[111,255],[11,69],[-2,44],[.60,1]],
                         'min_component':5,'feather':.65,'sample_box':[2,2,14,14],
                         'sample_min_green':165,'min_samples':40,'quantile':.65}}
        for name, rgb in [('idle',(248,210,190)),('talk',(250,200,180))]:
            image=Image.new('RGBA',(64,64),rgb+(128,))
            for y in range(64):
                for x in range(64):
                    if x%16==0: image.putpixel((x,y),(40,30,20,255))
                    if y%16==0: image.putpixel((x,y),(99,88,77,0))
            image.save(self.source/'actions'/f'{name}.png')

    def test_preserves_protected_pixels_and_alpha(self):
        report=run(self.source,self.root/'result',self.profile)
        self.assertEqual(len(report['frames']),32)
        for name in ('idle','talk'):
            before=Image.open(self.source/'actions'/f'{name}.png')
            after=Image.open(self.root/'result/actions'/f'{name}.png')
            self.assertEqual(before.getchannel('A').tobytes(),after.getchannel('A').tobytes())
            self.assertEqual(before.getpixel((0,2)),after.getpixel((0,2)))
            self.assertEqual(before.getpixel((2,0)),after.getpixel((2,0)))
            if name=='idle': self.assertEqual(before.tobytes(),after.tobytes())
            else: self.assertGreater(after.getpixel((8,8))[1],before.getpixel((8,8))[1])
        with self.assertRaisesRegex(ValueError,'new output'):run(self.source,self.root/'result',self.profile)

    def test_rejects_unsafe_parameters_and_source_overwrite(self):
        with self.assertRaisesRegex(ValueError,'separate'):run(self.source,self.source,self.profile)
        invalid=copy.deepcopy(self.profile);invalid['headroom']=1
        with self.assertRaisesRegex(ValueError,'Headroom'):run(self.source,self.root/'invalid',invalid)
        invalid=copy.deepcopy(self.profile);invalid['frame_size']=[32,32]
        with self.assertRaisesRegex(ValueError,'4x4'):run(self.source,self.root/'badsize',invalid)

    def test_empty_selection_rejected(self):
        image=Image.new('RGBA',(16,16),(0,0,0,0))
        with self.assertRaisesRegex(ValueError,'Insufficient'):sample(image,select(image,self.profile['selection']),self.profile['selection'])

if __name__=='__main__':unittest.main()
