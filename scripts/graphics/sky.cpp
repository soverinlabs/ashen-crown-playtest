// Parallel orthographic sky visibility bake, metres in Three's Y-up system.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>
#include <thread>
using namespace std;
struct P{float x,y,z;};
struct Face{P a,b,c;};
constexpr int W=4096,H=4096,N=512*32*512,G=4096*4096;
const int threads=5, samples=80;
vector<Face> faces;
vector<unsigned char> hits[threads];
void bake(int k){
 vector<float> d(W*H);
 auto& sum=hits[k];sum.resize(N+G);
 for(int s=k;s<samples;s+=threads){
  float t=(s+.5f)/samples, angle=s*2.399963f, m=sqrt(t/(1-t));
  float u=cos(angle)*m,v=sin(angle)*m;
  auto project=[&](P p){return P{(p.x-u*p.y)*16+2047.5f,p.y,(p.z-v*p.y)*16+2047.5f};};
  fill(d.begin(),d.end(),-10.f);
  for(auto& f:faces){
   P a=project(f.a),b=project(f.b),c=project(f.c);
   int x0=max(0,(int)ceil(min({a.x,b.x,c.x}))),x1=min(W-1,(int)max({a.x,b.x,c.x}));
   int z0=max(0,(int)ceil(min({a.z,b.z,c.z}))),z1=min(H-1,(int)max({a.z,b.z,c.z}));
   float bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
   float den=bx*cz-bz*cx;if(abs(den)<.00001f)continue;
   bx/=den;bz/=den;cx/=den;cz/=den;
   for(int z=z0;z<=z1;++z)for(int x=x0;x<=x1;++x){
    float l=(x-a.x)*cz-(z-a.z)*cx,r=(z-a.z)*bx-(x-a.x)*bz;
    if(l>=0&&r>=0&&l+r<=1){auto& h=d[z*W+x];h=max(h,a.y+l*(b.y-a.y)+r*(c.y-a.y));}
   }
  }
  auto visible=[&](P p){
    auto a=project(p);int x=round(a.x),z=round(a.z);
    return x<0||x>=W||z<0||z>=H||d[z*W+x]<p.y+.018f;
  };
  int i=0;
  for(int z=0;z<512;z++)for(int y=0;y<32;y++)for(int x=0;x<512;x++)
   sum[i++]+=visible({(x-255.5f)*.5f,(y+.5f)*.5f,(z-255.5f)*.5f});
  for(int j=0;j<G;j++)sum[i++]+=d[j]<.03f;
 }
}
int main(){
 Face f;while(fread(&f,sizeof f,1,stdin))faces.push_back(f);
 if(faces.empty())return 1;
 thread jobs[threads];for(int k=0;k<threads;k++)jobs[k]=thread(bake,k);
 for(auto& j:jobs)j.join();
 for(int i=0;i<N+G;i++){int n=0;for(auto &h:hits)n+=h[i];putchar(n*255/samples);}
}
