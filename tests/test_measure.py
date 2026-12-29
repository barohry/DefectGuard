import unittest, tempfile, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from measure import light_pass,white_count,batch,dark as score,locked,CRITERIA,lab,de00,Image,np,json,hashlib
from blind import seal,unpack,prepare,reveal
def dark(*args,**kw):
    flags=dict(seconds=300,method='auto',autoAvailable=True,adjustments=1,blind=True)
    return score(*args,**(flags|kw))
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
            items.append([self.image(f's{i}.jpg',100,a),self.image(f's{i}.png',120,dst)])
        self.assertTrue(batch(items,300,True,b)['passed'])
        for x in [1599,1601]:
            items[0][1]=self.image('s0.png',120,(x,160))
            self.assertTrue(batch(items,299,True,b)['passed'])
        self.assertFalse(batch(items,300.1,True,b)['passed'])
        self.assertFalse(batch(items,299,False,b)['passed'])
        for size in [(1602,160),(160,1600),(1600,163)]:
            items[0][1]=self.image('s0.png',120,size)
            self.assertEqual(batch(items,10,True,b)['specOK'],9)
        items[0][1]=self.image('s0.png',101,(1600,160))
        self.assertEqual(batch(items,10,True,b)['lightOK'],9)
        for value in [155,255]:
            items[0][1]=self.image('s0.png',value,(1600,160))
            self.assertFalse(batch(items,50,True,b)['passed'])
        white=Image.new('RGB',(1600,160),(115,)*3)
        white.paste((255,255,255),(0,0,90,160));white.save(items[0][1])
        self.assertEqual(batch(items,50,True,b)['clipOK'],9)
        items[0][1]=items[1][1]
        with self.assertRaises(ValueError):batch(items,10,True,b)
        items[0][1]=self.root/'wrong.png'
        with self.assertRaises(ValueError):batch(items,10,True,b)
        items[0][1]=self.root/'missing'/'s0.png'
        self.assertFalse(batch(items,10,True,b)['passed'])
        items[0][1]=None
        self.assertFalse(batch(items,1,True,b)['passed'])
        items[0][1]=items[0][0]
        with self.assertRaises(ValueError):batch(items,1,True,b)
        with self.assertRaises(ValueError):batch(items[:9],1,True,b)
    def test_boundaries(self):
        self.assertTrue(light_pass(3,5,b)); self.assertTrue(light_pass(15,-1,b))
        for y,p in [(3,5.001),(2.99,0),(15.01,0),(60,100)]:self.assertFalse(light_pass(y,p,b))
        im=Image.new('RGB',(2,1),(250,250,250));im.putpixel((1,0),(255,249,255))
        self.assertEqual(white_count(im,b),1)
        a=self.image('aa.png',160);u=self.image('bb.png',80);z=self.image('cc.png',160)
        for opts in [dict(seconds=301),dict(adjustments=2),dict(blind=False),dict(autoAvailable=False)]:
            self.assertFalse(dark(a,u,z,d,**opts)['passed'])
        self.assertTrue(dark(a,u,z,d,autoAvailable=False,method='brightness')['passed'])
    def test_sealed(self):
        import contextlib,io
        private=self.root/'safe'; public=self.root/'hashes.json'; folder=self.root/'out'
        log=io.StringIO()
        with contextlib.redirect_stdout(log),contextlib.redirect_stderr(log):
            seal(private,public)
            for k in ('D01','D02'):
                pic=Image.new('RGB',(9,9),(180,)*3)
                pic.save(private/(k+'.jpg'),exif=b'Exif\x00\x00')
            prepare(folder,private,public)
        self.assertFalse(log.getvalue())
        self.assertEqual(sorted(p.name for p in folder.iterdir()),['D01.png','D02.png'])
        for k,v in unpack(private,public).items():
            self.assertNotIn(v['nonceHex'],public.read_text())
            self.assertNotIn(str(v['evMicros']),public.read_text())
            with Image.open(folder/(k+'.png')) as img:
                self.assertEqual(img.info,{})
                px=img.getpixel((0,0))[0]
                self.assertTrue(70<px<120)
                linear=((180/255+.055)/1.055)**2.4
                expected=round(255*(1.055*(linear*2**(v['evMicros']/1e6))**(1/2.4)-.055))
                self.assertEqual(px,expected)
        with self.assertRaises(ValueError):reveal([],self.root/'out.json',private,public)
        public.write_text(json.dumps({'D01':'bad'}))
        with self.assertRaises(ValueError):unpack(private,public)
    def test_lock(self):
        with self.assertRaises(ValueError):locked(CRITERIA,'bad')
        if json.loads(CRITERIA.read_bytes())['lockedAt']:
            self.assertEqual(locked(CRITERIA,CRITERIA.with_suffix('.sha256').read_text().strip()),cfg)
        f=self.root/'sample.json'
        f.write_text(json.dumps(dict(lockedAt='2000-01-01T00:00:00Z',tasks=cfg)))
        digest=hashlib.sha256(f.read_bytes()).hexdigest()
        self.assertEqual(locked(f,digest),cfg)
        f.write_bytes(f.read_bytes()+b' ')
        with self.assertRaises(ValueError):locked(f,digest)
if __name__=='__main__':unittest.main()
