import unittest, tempfile, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from measure import batch,dark,locked,CRITERIA,lab,de00,Image,np,json,hashlib
cfg=json.loads(CRITERIA.read_bytes())['tasks']
b,d=cfg['batch-resize'],cfg['dark-photo']

class Test(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory(dir=Path.cwd().parent,ignore_cleanup_errors=True)
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
    def image(self,name,value,size=(12,10)):
        p=self.root/name
        Image.new('RGB',size,(value,)*3).save(p)
        return p
    def test_cie(self):
        for x,y,expected in [([50,2.6772,-79.7751],[50,0,-82.7485],2.0425),
                             ([50,3.1571,-77.2803],[50,0,-82.7485],2.8615),
                             ([50,0,0],[50,-1,2],2.3669)]:
            self.assertAlmostEqual(float(de00(np.array(x),np.array(y))),expected,4)
            self.assertAlmostEqual(float(de00(np.array(y),np.array(x))),expected,4)
        self.assertAlmostEqual(float(lab(Image.new('RGB',(1,1),'white'))[0,0,0]),100,4)
    def test_dark(self):
        a=self.image('a.png',150);z=self.image('z.png',30)
        self.assertTrue(dark(a,z,self.image('y.png',149),d)['passed'])
        self.assertFalse(dark(a,z,self.image('t.png',30),d)['passed'])
        with self.assertRaises(ValueError):dark(a,a,z,d)
        with self.assertRaises(ValueError):dark(a,z,self.image('w.png',149,(10,12)),d)
    def test_batch(self):
        items=[]
        for i in range(10):
            a=(3000,300) if i<6 else (300,3000)
            dst=(1600,160) if i<6 else (160,1600)
            items.append([self.image(f's{i}.jpg',100,a),self.image(f'o{i}.png',120,dst)])
        self.assertTrue(batch(items,300,True,b)['passed'])
        for x in [1599,1601]:
            items[0][1]=self.image('x.png',120,(x,160))
            self.assertTrue(batch(items,299,True,b)['passed'])
        self.assertFalse(batch(items,300.1,True,b)['passed'])
        self.assertFalse(batch(items,299,False,b)['passed'])
        for size in [(1602,160),(160,1600),(1600,163)]:
            items[0][1]=self.image('x.png',120,size)
            self.assertEqual(batch(items,10,True,b)['specOK'],9)
        items[0][1]=self.image('x.png',101,(1600,160))
        self.assertEqual(batch(items,10,True,b)['lightOK'],9)
        items[0][1]=None
        self.assertFalse(batch(items,1,True,b)['passed'])
        items[0][1]=items[0][0]
        with self.assertRaises(ValueError):batch(items,1,True,b)
        with self.assertRaises(ValueError):batch(items[:9],1,True,b)
    def test_lock(self):
        with self.assertRaises(ValueError):locked(CRITERIA,'bad')
        f=self.root/'sample.json'
        f.write_text(json.dumps(dict(lockedAt='2000-01-01T00:00:00Z',tasks=cfg)))
        digest=hashlib.sha256(f.read_bytes()).hexdigest()
        self.assertEqual(locked(f,digest),cfg)
        f.write_bytes(f.read_bytes()+b' ')
        with self.assertRaises(ValueError):locked(f,digest)
if __name__=='__main__':unittest.main()
