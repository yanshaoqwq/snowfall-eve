'use strict';

// Microphone only. Downsample mono to 12 kHz and use logarithmic companding
// so a 40 ms packet fits in the same 512-byte envelope as game inputs.
class VoiceInput extends AudioWorkletProcessor{
  constructor(){
    super();
    this.packet=new Uint8Array(480);
    this.phase=this.sum=this.count=this.index=this.energy=this.tail=0;
  }
  process(inputs){
    const mono=inputs[0][0];
    if(!mono)return true;
    for(const sample of mono){
      this.sum+=sample;
      this.count++;
      this.phase+=12000;
      if(this.phase<sampleRate)continue;
      this.phase-=sampleRate;
      const x=Math.min(1,Math.max(-1,this.sum/this.count));
      this.sum=this.count=0;
      this.energy+=x*x;
      this.packet[this.index++]=(x<0?128:0)+Math.round(127*Math.log1p(255*Math.abs(x))/Math.log(256));
      if(this.index===480){
        if(this.energy>480*.0025**2)this.tail=9;
        if(this.tail>0){
          this.tail--;
          this.port.postMessage({frame:this.packet.buffer,time:currentTime},[this.packet.buffer]);
          this.packet=new Uint8Array(480);
        }
        this.index=this.energy=0;
      }
    }
    return true;
  }
}
registerProcessor('nearby-input',VoiceInput);
