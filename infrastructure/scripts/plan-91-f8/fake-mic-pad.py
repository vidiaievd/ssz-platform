import wave,struct,random,sys
# Plan 91 pronunciation phase 10: wraps a synthesised word in room noise (1 s before, 2.2 s after) so the phone auto-stop has a background to learn.
# usage: python3 -I fake-mic-pad.py word.wav word_padded.wav
src,dst=sys.argv[1],sys.argv[2]
w=wave.open(src);n=w.getnframes();r=w.getframerate()
d=list(struct.unpack('<%dh'%n,w.readframes(n)))
random.seed(1)
noise=lambda s:[int(random.gauss(0,12)) for _ in range(int(r*s))]  # about -65 dBFS room
out=noise(1.0)+d+noise(2.2)
o=wave.open(dst,'wb');o.setnchannels(1);o.setsampwidth(2);o.setframerate(r)
o.writeframes(struct.pack('<%dh'%len(out),*out));o.close()
