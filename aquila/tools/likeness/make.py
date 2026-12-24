# Part of the likeness tools: see README.md here.
# make.py name ... : fits those people to their portraits and lays their skin. Run from anywhere; four at a time is about right.
import sys,json,subprocess,os
def mix(old,fat,strong=0,s='female'):
    M={}
    for age,a in(('young',1-old),('old',old)):
        M[f'macrodetails/caucasian-{s}-{age}']=a
        for mu,b in(('averagemuscle',1-abs(strong)),('maxmuscle' if strong>0 else 'minmuscle',abs(strong))):
            for wt,c in(('averageweight',1-abs(fat)),('maxweight' if fat>0 else 'minweight',abs(fat))):
                k=f'macrodetails/universal-{s}-{age}-{mu}-{wt}'; M[k]=M.get(k,0)+a*b*c
    return json.dumps({k:round(v,4) for k,v in M.items() if v>1e-3})
WHO=dict(claudia=(.2,-.15),cornelia=(.05,-.15),vibia=(.12,-.05),aelia=(.05,.1),chelidon=(.12,-.1),mother=(.8,-.2),woman1=(.45,.2),woman2=(.65,-.25),woman3=(.1,0))
BASE=dict(mother='old',woman2='old',woman1='middleage')
HERE=os.path.dirname(os.path.abspath(__file__))
if __name__=='__main__':
    for n in sys.argv[1:]:
        subprocess.run([sys.executable,HERE+'/fit.py',n,mix(*WHO[n])],check=True); subprocess.run([sys.executable,HERE+'/skin.py',n,BASE.get(n,'young')+'_caucasian_female',*(['see'] if os.environ.get('SEE') else [])],check=True)
