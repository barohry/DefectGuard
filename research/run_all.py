"""Run inside V20, with the three source archives and the prior tool frames present."""
import os
for k in ['MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','OMP_NUM_THREADS']:os.environ[k]='2'
from pathlib import Path
import subprocess,sys
from train import train
from evaluate_roi import evaluate
if __name__=='__main__':
 os.chdir(Path(__file__).resolve().parent)
 evaluate(train())
 for f in ['cross.py','extra_old.py','verify20.py','intervals.py']:
  subprocess.run([sys.executable,'-X','utf8',f],check=True)
