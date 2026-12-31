// Read the daylight survey triangles. Each pixel stores 24 half-metre slices
// above a street cell, in RGB order. Sample all faces, including vertical walls.
#include <algorithm>
#include <cmath>
#include <cstdio>
struct Point {
    float x, y, z;
    float length() const { return std::sqrt(x*x+y*y+z*z); }
    Point operator-(Point p) const { return {x-p.x,y-p.y,z-p.z}; }
};
static unsigned char cells[2048][2048][3];
int main() {
    Point p[3];
    if (!std::fread(p, sizeof p, 1, stdin)) return 1;
    do {
        if (std::min({p[0].y,p[1].y,p[2].y}) >= 12 ||
            std::max({p[0].y,p[1].y,p[2].y}) < 1) continue;
        Point a=p[0], u=p[1]-a, v=p[2]-a;
        int n=std::max(1,(int)std::ceil(16*std::max({u.length(),v.length(),(u-v).length()})));
        for(int i=0;i<=n;++i) for(int j=0;j<=n-i;++j) {
            int x=int(1024+8*(a.x+(i*u.x+j*v.x)/n));
            int z=int(1024+8*(a.z+(i*u.z+j*v.z)/n));
            int y=int(2*(a.y+(i*u.y+j*v.y)/n));
            if(x>=0&&x<2048&&z>=0&&z<2048&&y>=2&&y<24)
                cells[z][x][y/8]|=1<<(y%8);
        }
    } while(std::fread(p, sizeof p, 1, stdin));
    return std::fwrite(cells,sizeof cells,1,stdout)!=1;
}
