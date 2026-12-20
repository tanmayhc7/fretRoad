"""Synthetic strummed guitar for the tone and live-feedback tests: additive strings, strum direction by string order, optional muted string and fret-buzz rattle."""
import numpy as np
sr=44100
def string(m,dur,seed,buzz=0.0):
    f=440*2**((m-69)/12); t=np.arange(int(sr*dur))/sr; rng=np.random.default_rng(seed); o=np.zeros_like(t)
    for h in range(1,16):
        fh=f*h*np.sqrt(1+0.00008*h*h)
        if fh>sr/2.2: break
        o+=1/h**1.1*(0.6+0.8*rng.random())*np.sin(2*np.pi*fh*t+rng.random()*6.28)*np.exp(-(1.5+0.4*h)*t)
    o*=np.minimum(1,t/0.002)
    if buzz:
        n=rng.standard_normal(len(t))
        # rattle: noise gated at the string period
        gate=(np.sin(2*np.pi*f*t)>0.85).astype(float)
        from numpy.fft import rfft,irfft
        N=len(n); F=rfft(n*gate); fr=np.fft.rfftfreq(N,1/sr); F[(fr<2000)|(fr>9000)]=0; r=irfft(F,N)
        o+=buzz*r/np.abs(r).max()*np.exp(-3*t)
    return o/np.abs(o).max()
SHAPES={'C':[48,52,55,60,64],'G':[43,47,50,55,59,67],'Am':[45,52,57,60,64],'F':[41,48,53,57,60,65],'D':[50,57,62,66]}
def strum(chord,direction,dur,seed,spread=0.007,mute=None,buzz=0.0,top=None):
    ms=list(SHAPES[chord]); 
    if mute is not None: ms=[m for i,m in enumerate(ms) if i!=mute]
    if direction=='U': ms=ms[::-1]
    if top: ms=ms[:top]
    out=np.zeros(int(sr*dur)+int(sr*0.1))
    for i,m in enumerate(ms):
        s=string(m,dur,seed*31+i,buzz)*(0.9 if direction=='D' else 0.7)
        a=int(i*spread*sr); out[a:a+len(s)]+=s[:len(out)-a]
    out=out[:int(sr*dur)]; f=int(sr*0.02); out[-f:]*=np.linspace(1,0,f)  # a hand damping the strings, not a click from a hard cut
    return out
def take(chords,bpm,pattern,bars,mute=None,buzz=None,lead=1.0):
    spb=60/bpm; total=lead+bars*4*spb+1; x=np.zeros(int(sr*total)); seed=1; beat=0
    for bar in range(bars):
        ch=chords[bar%len(chords)]
        for k,c in enumerate(pattern):
            if c not in 'DU': continue
            t=lead+(bar*4+k/2)*spb; dur=spb/2
            s=strum(ch,c,dur,seed,mute=(mute.get(ch) if mute else None),buzz=(buzz.get(ch,0) if buzz else 0)); seed+=1
            a=int(t*sr); x[a:a+len(s)]+=s
    x+=np.random.default_rng(7).standard_normal(len(x))*0.003
    return (x/np.abs(x).max()*0.6).astype(np.float32),lead,spb
