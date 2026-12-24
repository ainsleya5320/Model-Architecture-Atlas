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
MEN=dict(man1=(.3,.35,.1),man2=(.5,-.5,.2),man3=(.15,.3,.8),man4=(0,-.35,-.4),man5=(.7,.6,0),man6=(.25,0,.3),old1=(.9,-.2,-.3),old2=(.95,.1,-.2),hero0=(.05,0,.5),hero1=(.05,-.2,.4),hero2=(0,.05,.7),hero3=(.12,-.1,.5),hero4=(.05,-.05,.38),hero5=(.03,-.23,.2),hero6=(0,-.1,.5),hero7=(.08,-.1,.4),corvinus=(.55,-.45,-.2),crassipes=(.6,.8,-.3),felix=(.15,0,.5),naso=(0,-.2,.1),facundus=(.5,.45,-.4),rufinus=(.85,-.05,.5),drusus=(0,-.3,-.2),ferox=(.35,.1,.9),dagomar=(.05,.1,1),hermes=(.35,-.4,-.5),labeo=(.35,.05,.3),varenus=(.05,.2,.7),philon=(.65,-.3,-.3),bostar=(.1,-.2,.4),sabinus=(.2,-.4,0))
OLDER=dict(man2='middleage',man5='middleage',old1='old',old2='old',corvinus='middleage',crassipes='old',facundus='old',rufinus='old',ferox='middleage',hermes='middleage',labeo='middleage',philon='old')
BASE=dict(mother='old',woman2='old',woman1='middleage')
HERE=os.path.dirname(os.path.abspath(__file__))
if __name__=='__main__':
    for n in sys.argv[1:]:
        man=n in MEN; plain='young_african_male_bare' if n in('bostar','man6') else OLDER.get(n,'young')+'_caucasian_male' if man else BASE.get(n,'young')+'_caucasian_female'
        os.environ.get('SKIN') or subprocess.run([sys.executable,HERE+'/fit.py',n,mix(*(MEN[n] if man else WHO[n]),*(['male'] if man else []))],check=True); subprocess.run([sys.executable,HERE+'/skin.py',n,plain,*(['see'] if os.environ.get('SEE') else [])],check=True)
