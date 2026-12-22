"""Businesses owner: writes out_shops.json (facts plus a computed place on the wall for each shop).
Run in data/raw after bake.py (needs city.json, see $CITY, and dbg.pkl)."""
import json,math,pickle,os,re,collections
from shapely.geometry import Point,LineString
C=json.load(open(os.environ.get('CITY','../../src/city.json')));DB=pickle.load(open(os.environ.get('DBG','dbg.pkl'),'rb'));ids=DB['B'];KERB=DB['BL']
from shapely.ops import unary_union;from shapely.geometry import Polygon
_v,_i=C['water'];WATER=unary_union([Polygon([(_v[_i[k+q]*2]/100,_v[_i[k+q]*2+1]/100) for q in range(3)]) for k in range(0,len(_i),3)]).buffer(.05)
assert len(ids)==len(C['b']),'city.json and dbg.pkl come from different bakes'
O=lambda d:('OpenStreetMap, on-site check '+d,d)
E=lambda d:('OpenStreetMap, entry edited '+d,None)
R='city business registry (active)'
# building, name, kind, street, number, status, source, checked, x, z, extras
S=[]
def s(b,name,kind,street,num,status,src,x,z,**k):
    q,c=src if isinstance(src,tuple) else (src,None);S.append(dict(building=b,name=name,kind=kind,street=street,number=str(num),status=status,sign=k.get('sign'),signtext=k.get('signtext'),awning=k.get('awning'),terrace=bool(k.get('terrace')),src=q+(('; '+k['more']) if k.get('more') else ''),checked=k.get('checked',c),_x=x,_z=z,_w=k.get('w'),ghost=bool(k.get('ghost')),_at=k.get('at')))
SF,PS,EM,KG,TS,BR,BY='South Park,2nd Street,The Embarcadero,King Street,Townsend Street,Brannan Street,Bryant Street'.split(',')
S2,S3,S4=PS,'3rd Street','4th Street'
# ---------- 2nd Street
s(None,'Vacant storefront','vacant',S2,524,'closed',O('2023-05'),257,-208)
s('B072','Blue Bottle Coffee','cafe',SF,2,'open',O('2026-04'),260,-177,more='missionlocal.org 2026-07')
s('B064','Farmacy','restaurant',SF,1,'open',O('2026-04'),254,-141,terrace=1,more='theinfatuation.com/san-francisco/neighborhoods/south-beach')
s('B064','South Park Animal Hospital','other',SF,1,'unsure',O('2023-05'),257,-101)
s('B165','SAJJ Mediterranean','restaurant',S2,636,'open',O('2026-10'),258,6,terrace=1,more=R)
s('B159','Chronicle Books','shop',S2,680,'open',E('2026-11'),259,60,more=R)
s('B159','La Kalidad','cafe',S2,'680A','unsure','theinfatuation.com 2026-09-01: forthcoming in the former Birdbox space; '+R+' since 2026-07; no source says it has opened',260,72,checked='2026-09')
s('B159','Vacant (former Slice House)','vacant',S2,680,'closed',E('2026-12'),260,79,checked='2026-12')
s('B174','San Francisco Fire Department','office',S2,698,'open',E('2026-11'),260,101)
s('B179','El Porteño','cafe',S2,700,'open',E('2025-12'),258,147,more=R)
s('B198',"MoMo's",'restaurant',S2,760,'open',E('2026-11'),262,213,more='opentable.com listing; '+R)
s('B080','Cadre','shop',S2,543,'open',O('2026-04'),291,-164,more=R)
s(None,'Vacant storefront',"vacant",S2,'','closed',O('2023-05'),290,-157)
s('B086','Movida','restaurant',S2,555,'open','guide.michelin.com listing with hours, stored 2026-12-10; '+R,290,-149,checked='2026-12')
s('B077','Vacant (former 21st Amendment)','vacant',S2,563,'closed','sfist.com/2025/09/05: taproom closing for good',291,-140,checked='2025-09',w=9)
s('B080','Toyota Ventures','office',S2,525,'open',O('2026-04'),292,-178,more='registered at 533 2nd St')
s('B160','Public Storage','other',S2,611,'open',O('2023-05'),306,-31,more=R)
s('B143','United SF Parking','garage',S2,625,'unsure',R,300,11)
s('B138','Casa Sofia','restaurant',S2,701,'open','theinfatuation.com guide to restaurants near Oracle Park, 2026-09-21 (uncovered patio); opentable.com; '+R,288,151,terrace=1,checked='2026-06')
s('B062','GitHub','office','Colin P Kelly Jr Street',88,'unsure',O('2023-05'),353,-36)
# ---------- South Park
s('B298','Black Mountain Construction','office',SF,147,'open',O('2026-04'),75,-132,more=R)
s('B079','Hotel Madrid','hotel',SF,22,'open',O('2026-04'),213,-184,more='missionlocal.org 2026-07')
s('B079','Vacant (former Mexico Au Parc)','vacant',SF,24,'closed',O('2026-04'),208,-185,more='missionlocal.org 2026-07')
s('B310','Caffe Centro','cafe',SF,102,'open',O('2026-04'),128,-186,sign='#2f6b45',more='missionlocal.org 2026-07 (green sign)',checked='2026-07')
s('B318','South Park Cafe','vacant',SF,108,'closed',O('2026-04'),113,-186,sign='#2f5a3c',signtext='#c9a24a',more='missionlocal.org 2026-07 (closed 2020; green front with gold lettering still up)',checked='2026-07',ghost=1)
s('B319','Flour & Branch','cafe',SF,'155A','open','theinfatuation.com new openings guide, read 2026-12-22, lists it as opened in October 2026; '+R+' since 2026-02',67,-134,checked='2026-12')
for b,n,no,x,z in[('B177','Notable Capital',21,213,-137),('B177','Coatue',21,210,-134),('B202','Accel',35,175,-128),('B239','Kleiner Perkins',101,128,-123),('B298','Touring Capital',115,116,-132),('B298','Icon Ventures',117,112,-132),('B269','Playstudios',112,104,-186),('B268','Thomvest',138,79,-187),('B268','Flourish',140,75,-186),('B306','Multistudio',156,64,-185),('B317','Curie.Bio',158,58,-182),('B265','Zetta Venture Partners',168,37,-175),('B212','State Farm',188,15,-172),('B106','Maschmeyer Group Ventures',46,191,-186)]:
    s(b,n,'office',SF,no,'open',O('2026-04'),x,z)
# ---------- 3rd Street
s('B272',"Jack's Market",'market',S3,471,'open',O('2024-06'),11,-313,more=R)
s('B270','Garaje','restaurant',S3,475,'open',O('2025-02'),13,-304,more=R)
s('B316','Soma Pizza','restaurant',S3,483,'open',O('2025-02'),12,-297,more=R)
s('B293','Copper Chimney','restaurant',S3,489,'open',E('2026-05'),12,-290,more=R+' since 2025-09')
s('B313','Shawarmaji','restaurant',S3,493,'unsure',R+' since 2026-12; the former tenant (Flour & Branch) is marked disused in OpenStreetMap 2026-07',12,-281,checked='2026-12')
s('B213','Limn','shop',S3,501,'unsure',R+' since 2026-10',10,-229,checked='2026-10')
s('B213','True Ventures','office',S3,501,'open',O('2026-04'),23,-235,more='registered at suite 200')
s('B302',"Neill's Grocery & Liquor",'market',S3,521,'open',O('2026-04'),13,-209,more=R)
s('B263','Shell','garage',S3,551,'open',O('2026-04'),23,-110,more=R)
s('B194','Golden Goat Coffee','cafe',S3,599,'open',O('2026-04'),12,-96,more=R)
s('B021','Dartealing Lounge','cafe',S3,470,'open',O('2024-11'),-15,-315,more=R)
s('B021','Vacant (former physical therapy)','vacant',S3,470,'closed',O('2024-11'),-18,-310)
s('B021','Polished Nest','salon',S3,470,'open',O('2024-11'),-17,-305,more=R)
s('B008','Hakashi Sushi Bar & Grill','restaurant',S3,474,'open',O('2026-07'),-15,-296)
s('B227','Vacant (former dry cleaner)','vacant',S3,588,'closed',O('2026-04'),-15,-94)
s('B227','Cafe Buenos Aires','cafe',S3,590,'open',O('2026-04'),-15,-90)
s('B227','Kinoko','office',S3,592,'open',O('2026-04'),-15,-82)
s('B252','Local Tap','bar',S3,600,'open',E('2026-11'),-14,-48,more=R)
s('B149','OpenGov','office',S3,660,'open',O('2026-11'),-14,53)
s('B237','Alchemist','bar',S3,679,'open',O('2026-11'),14,65,more=R)
s('B237','Woodbury','bar',S3,685,'open',O('2026-11'),14,73,more=R,terrace=1)
s('B210','Game Post','shop',S3,689,'open',O('2026-11'),13,86,more=R)
s('B210','Vacant storefront','vacant',S3,'','closed',O('2026-11'),13,102)
s('B210','3rd & Townsend Corner Store','market',S3,699,'open',O('2026-11'),13,111,more=R)
s('B311','Hyatt Place','hotel',S3,701,'open',O('2026-11'),13,150,more=R)
s('B311','Kaiyō Rooftop','bar',S3,701,'open',O('2026-11'),13,161,more='bar is on the 12th floor, street entrance only; '+R,w=3)
s('B230','Vacant (former EA Cafe)','vacant',S3,735,'closed',O('2026-11'),13,189)
s('B230','The Port of Peri Peri','restaurant',S3,737,'open',O('2026-11'),13,196,more=R)
s('B230','Candlestick Park Sports Bar','bar',S3,747,'open',O('2026-11'),13,208,more=R)
s('B230','CardVault','shop',S3,761,'open',O('2026-11'),13,222,more=R)
s('B135','Taco Bell Cantina','restaurant',S3,710,'open',O('2026-10'),-15,148,more=R)
# ---------- 4th Street
s('B054','Hotel Utah Saloon','bar',S4,500,'open',E('2026-11'),-289,-242,more='songkick.com listings; '+R)
s('B054','The Utah Inn','hotel',S4,504,'open',O('2025-11'),-289,-236,more=R)
s('B015','Thriller Social Club','bar',S4,508,'open',E('2026-11'),-289,-226,more=R)
s('B013','The Grand','club',S4,520,'open','discotech.me event listed for 2026-12-12; '+R,-289,-207,checked='2026-12')
s('B044','Vacant (former Oasis Arts)','vacant',S4,560,'closed',E('2026-11'),-289,-151)
s('B052','Taksim','restaurant',S4,564,'open',E('2026-11'),-289,-140,more='theinfatuation.com guide to restaurants near Oracle Park; '+R)
s('B128','Quê Việt','restaurant',S4,570,'open',E('2025-12'),-290,-121,more=R)
s('B123','Side','office',S4,580,'open',E('2026-11'),-290,-104,more=R)
s('B131','Vacant (former dive shop)','vacant',S4,584,'closed',O('2026-12'),-290,-95)
s('B005','RHL Rehearsal','other',S4,525,'unsure',E('2026-11'),-264,-214,more=R)
s('B000','Andrea Schwartz Gallery','gallery',S4,545,'open',E('2026-11'),-264,-177,more=R)
s('B000','Huge Design','office',S4,565,'open',E('2026-11'),-264,-142,more=R+' since 2026-08')
s('B282','Latte Express','cafe',S4,648,'open',O('2023-05'),-289,19,more=R+' since 2024-07')
s('B156','Fanta Cleaners','shop',S4,650,'open',E('2026-11'),-289,48,more=R)
s('B156','The UPS Store','shop',S4,660,'open',E('2026-11'),-289,62)
s('B156','Walgreens','shop',S4,670,'open',O('2026-08'),-289,100,more=R,w=12)
s('B164','United Barbell','gym',S4,681,'unsure',E('2026-11'),-265,67,more='no city registration found')
s('B164','Coffee Wafflee','cafe',S4,685,'open',E('2026-04'),-265,89,more=R,terrace=1)
s('B161','Subway','restaurant',S4,700,'open',O('2026-09'),-289,160,more=R)
s('B161',"Tazza D'Amore",'cafe',S4,700,'open',E('2026-11'),-289,168,more=R)
# ---------- Bryant Street
s('B242','Lamplighters Music Theatre','other',BY,469,'open',E('2026-11'),89,-243,more=R)
s('B297','SOMA Daycare & Preschool','other',BY,473,'open',O('2023-05'),77,-243,more=R)
s('B092','Murphy Printing','shop',BY,424,'open',O('2023-05'),193,-268,more=R)
s('B027','Lava Restaurant & Lounge','bar',BY,527,'open',O('2026-07'),-93,-243,more=R)
s('B009','Palmetto Superfoods','cafe',BY,531,'unsure',R+' since 2024-07; lease reported by connectcre.com',-108,-243)
s('B007','Highwire Coffee','cafe',BY,555,'unsure',R+' since 2026-07',-178,-243,checked='2026-07',at=(-178.8,-242.42)) # between two columns
s('B038','Vacant (former Chili Lemon Garlic)','vacant',BY,'','closed',O('2026-07'),-63,-268)
s('B017','Vacant (former Black Hammer Brewing)','vacant',BY,544,'closed',O('2026-07'),-124,-268,more='the brewery registered here again in 2026-09')
s('B016','Standard Metal Products','other',BY,558,'unsure',R,-163,-268)
s('B056','Pro Speed Auto Body','garage',BY,562,'open',O('2023-05'),-176,-268,more=R)
s('B020','Pacific Auto Works','garage',BY,564,'open',O('2023-05'),-188,-268,more=R)
s('B030','Shell','garage',BY,598,'open',E('2024-01'),-246,-272,more=R)
s('W025','Scott Richards Contemporary Art','gallery',BY,355,'unsure',R,389,-243)
s('W031','Suchada Thai Massage','salon',BY,38,'open',O('2024-06'),908,-272,more=R)
# ---------- Brannan Street
s('B321','JAX Vineyards','bar',BR,326,'open','exploretock.com/jaxvineyardssf; '+R,195,-78)
s('B253','The Natural','gym',BR,358,'open',E('2026-04'),105,-78,more=R)
s('B225','Spherecast','office',BR,370,'open',O('2026-04'),78,-81,at=(91.3,-74.31))
s('B225','Standard Sheet Metal','other',BR,366,'open',O('2026-04'),86,-78)
s('B227','Buhler Commercial Construction','office',BR,400,'open',O('2026-04'),-22,-78)
s('B227','Divine Yoga Studio','gym',BR,406,'open',O('2026-04'),-27,-78)
s('B227','J Body Works','gym',BR,410,'open',O('2026-04'),-31,-78)
s('B280','Epic Church','other',BR,414,'open',O('2026-04'),-59,-79,more=R)
s('B256','Brickhouse Cafe & Bar','cafe',BR,426,'open',O('2026-04'),-93,-76,more=R,terrace=1)
s('B200','Olivia Travel','office',BR,434,'open',O('2026-04'),-111,-78,more=R)
s('B219','440 Brannan Studio','shop',BR,440,'unsure',E('2023-05'),-137,-78)
s('B241',"Vacant (former Alexander's Steakhouse)",'vacant',BR,448,'closed',O('2026-07'),-151,-78,more='theinfatuation.com winter openings guide, read 2026-12-22, lists a restaurant, Lawrence, still to open here',checked='2026-12',w=9)
s('B221','US Post Office','other',BR,460,'open',E('2024-07'),-182,-78)
s('B014','Vacant (former bank)','vacant',BR,490,'closed','sfyimby.com/2023/06 redevelopment report',-254,-75,checked='2023-06')
s('B126','Marlowe','restaurant',BR,500,'open',O('2026-04'),-292,-76,more=R)
s('B124','Vacant (former bar)','vacant',BR,510,'closed',E('2026-11'),-319,-75)
s('B132','STIIIZY','shop',BR,518,'open',E('2025-12'),-341,-75,more=R)
s('B141','Rooh','restaurant',BR,333,'open',O('2025-12'),188,-48,more='theinfatuation.com; '+R)
s('B264','The Closer Shave','salon',BR,'411A','open',E('2026-09'),-40,-50,more=R)
s(None,'Saam','restaurant',BR,415,'open','sfist.com/2026/07/24 (opened in the former Sun and Moon); theinfatuation.com; sfstandard.com 2026-10-19',-52,-48,checked='2026-10')
s('B148','ColorBloq','other',BR,435,'unsure',E('2026-11'),-112,-48)
s('W015','Noor','restaurant',BR,100,'open',O('2026-09'),753,-83,more=R)
s('W016',"L'Academy Preschool",'other',BR,140,'open',E('2026-08'),700,-86,more=R)
s('W015','Vacant (former convenience store)','vacant',BR,120,'closed',E('2026-11'),724,-86,more='a preschool registered at this number in 2026-05')
s('W026','Peter Panos','shop',BR,199,'open',O('2024-06'),606,-52,more='tailor; '+R)
s('W026','City Dogs','shop',BR,177,'open',O('2024-06'),621,-52,more=R)
s('W026','Aveda','salon',BR,155,'open',O('2024-06'),641,-52,more='registered as Cetana Salon Spa')
s('W026','Brannan Street Acupuncture','salon',BR,141,'open',O('2024-06'),655,-52)
s('W032','Vacant (former tea shop)','vacant',BR,270,'closed',O('2023-10'),386,-80)
s(None,'The Wine Club','shop','Federal Street',42,'unsure',R+' since 2020-04',445,-192,checked='2026-12')
s('W013','Splunk','office',BR,250,'unsure',O('2023-05'),416,-80)
# ---------- Townsend Street
s('B187','Merkado','restaurant',TS,130,'open','toasttab.com ordering page; 48hills.org 2025-12; '+R,191,118,checked='2025-12')
s('B186','Sky Parking','garage',TS,136,'unsure',R,167,118)
s('B150','Tower Valet Parking','garage',TS,148,'unsure',R,126,118)
s('B153','Saison','restaurant',TS,178,'open','theinfatuation.com guide to restaurants near Oracle Park; opentable.com; saisonsf.com',82,118,checked='2026-06')
s('B172','Fremont Bank','bank',TS,200,'unsure',E('2023-04'),-25,116,more=R)
s('B216','Vacant storefront','vacant',TS,210,'closed',E('2023-04'),-42,117)
s('B216','Mestiza','restaurant',TS,214,'unsure',R+' since 2022-07',-50,117)
s('B216',"Bar Malone's",'bar',TS,216,'open','sfist.com/2026/06/05; theinfatuation.com',-60,117,checked='2026-06')
s('B196','Guitar Solo','shop',TS,230,'open','mapquest.com listing marked open; '+R,-105,117)
s('B196','Saison Cellar & Wine Bar','bar',TS,234,'open',E('2026-05'),-112,117,more=R)
s('B196','Cafe Okawari','cafe',TS,236,'open',E('2026-11'),-120,117,more='theinfatuation.com; '+R,terrace=1)
s('B196','Nirvana Soul','cafe',TS,242,'open',O('2026-10'),-126,117,more=R)
s('B196','Mulberrys Garment Care','shop',TS,244,'unsure',E('2023-04'),-131,117)
s('B189','Vacant (former furniture store)','vacant',TS,290,'closed',O('2025-11'),-213,117,w=10)
s('B145','The Bagel Bakery Cafe','cafe',TS,151,'open',R+' since 2025-07',116,143,checked='2025-07')
s(None,'Yummy Plates','cafe',TS,177,'open','theinfatuation.com review and Oracle Park guide (unit 135; one pavement table)',81,143,checked='2026-06',terrace=1,at=(84.8,146.25)) # clear of the building's own canopied entrance
s('B260','Caltrain Bike Station','garage',TS,311,'open','caltrain.com/projects/san-francisco-bike-parking-facility',-350,147)
s('W001','South Beach Cafe','cafe',EM,800,'open',O('2023-05'),478,165,more=R,terrace=1)
s('W023','House of Hunan','restaurant',TS,2,'open',O('2023-05'),540,62,more=R)
s('W023',"Town's End Brunch",'restaurant',TS,2,'open',O('2023-05'),537,91,more='mapquest.com listing marked open; '+R)
s('W023','Bateau Hair Salon','salon',TS,2,'open',O('2023-05'),527,116,more=R)
# ---------- King Street
s('B166','Underdogs Cantina','restaurant',KG,128,'open','thebolditalic.com and funcheap.com events 2026-03; '+R,185,226,checked='2026-03')
s('B204','Bar VIA','bar',KG,136,'open',O('2023-07'),150,226)
s('B204','Hotel VIA','hotel',KG,138,'open','current booking.com, expedia.com and hotels.com listings',142,226)
s('B185','Bravado','cafe',KG,170,'open',O('2026-09'),82,226,more=R)
s('B185','King Street Dental Center','office',KG,170,'open',E('2023-04'),67,226,more=R)
s('B178','Willie Mays Experience','other',KG,190,'unsure',R+' since 2024-05',40,226)
s('B135','Lucky Strike','club',KG,200,'open',O('2026-11'),-26,220,more=R,w=12)
s('B135','Vacant storefront','vacant',KG,216,'closed',O('2026-11'),-66,220)
s('B135','Vacant (former gym)','vacant',KG,236,'closed',O('2026-11'),-79,220,more='The Yard Gym registered here in 2026-10')
s('B135','Castle','shop',KG,238,'open',O('2026-11'),-92,220)
s('B135','Sutter Health Urgent Care','office',KG,240,'open',O('2026-11'),-103,220,more=R,w=7)
s('B135','Vacant (former Umami Burger)','vacant',KG,242,'closed',O('2026-11'),-114,220)
s('B136','Vacant (former Tender Greens)','vacant',KG,266,'closed',O('2026-11'),-163,222)
s('B136','Pilates Addiction','gym',KG,272,'open',O('2026-11'),-186,222,more=R)
s('B136','CosmoProf','shop',KG,274,'unsure',R+' since 2026-09',-195,222,checked='2026-09')
s('B136','Vacant (former Starbucks)','vacant',KG,280,'closed',O('2026-11'),-204,222)
s('B136','Wells Fargo','bank',KG,286,'open',O('2026-11'),-217,222)
s('B136','Safeway','market',KG,298,'open',O('2026-11'),-240,222,more=R,w=15)
s('B139','Flagship Athletic Performance','gym',KG,201,'open',O('2026-11'),-26,279)
s('B139','Earl of Sandwich','restaurant',KG,213,'unsure',O('2024-09'),-47,279,at=(-42.3,273.36)) # clear of the building's own canopied entrance
s('B139','Vacant storefront','vacant',KG,215,'closed','loopnet listing: suite 215 for lease since 2026-02-18',-70,279,checked='2026-02')
s('B139','Vacant storefront','vacant',KG,217,'closed','loopnet listing: suite 217 for lease since 2026-02-18',-84,279,checked='2026-02')
s('B139','Hanabi Sushi & Boba','restaurant',KG,219,'unsure',R+' since 2025-09',-94,279,checked='2025-09')
s('B139','Amazing Nails','salon',KG,221,'open',O('2023-05'),-104,279,more=R)
s('B139','Supercuts','salon',KG,223,'open',O('2023-05'),-116,279,more=R)
s('B139','Happy King Pizza','restaurant',KG,227,'open',O('2026-11'),-137,279)
s('B144','Chase','bank',KG,255,'open',O('2026-11'),-160,279)
s('B144','Thy Spa','salon',KG,255,'open',O('2026-11'),-186,279,more=R)
s('B176','San Francisco Dental Spa','office',KG,255,'open',O('2026-11'),-214,279,w=5)
s('B140','Vacant (former Death by Taco)','vacant',KG,301,'closed',O('2024-02'),-300,315,more='commercialsearch.com: two restaurant spaces for lease, updated 2026-09-07')
s('B140','Vacant storefront','vacant',S4,301,'closed',O('2024-09'),-300,290)
s('B140','Bark Avenue SF','shop',KG,301,'unsure',R+' since 2025-06',-318,318,checked='2025-06')
# ---------- alleys
s('B025','Robot.com','office','Ritch Street',218,'open',O('2026-04'),-76,-216)
s('B226','Uplift Barbell','gym','Ritch Street',236,'open',R+' since 2023-06',-76,-185,checked='2023-06')
s('B238','Wabi-Sabi SF','restaurant','Ritch Street',246,'open',O('2026-04'),-76,-166,more=R)
s('B224','Victory Hall & Parlor','bar','Ritch Street',360,'open',E('2025-11'),-76,41,more=R,terrace=1)
s('B224','Little Skillet','restaurant','Ritch Street',360,'open','theinfatuation.com guide to restaurants near Oracle Park; '+R,-76,52,checked='2026-06')
s('B223','25 Lusk','restaurant','Lusk Street',25,'open','opentable.com and exploretock.com listings; '+R,-134,67)
s('B057','Robotics Center of Silicon Valley','office','Welsh Street',90,'open',E('2026-07'),-235,-196,more=R+' since 2026-06')
s('B029','The Sarap Shop','restaurant','Stillman Street',171,'open',O('2025-11'),-197,-314)
# ---------- Embarcadero and Bayside Village side
s('W012','Delancey Street Restaurant','restaurant',EM,600,'open',O('2024-09'),712,-42,more='opentable.com; '+R,terrace=1,w=11)
s('W012','Vacant (former cleaners)','vacant',EM,600,'closed',O('2023-05'),677,-9)
s('W029','Vacant (former Crossroads Cafe)','vacant','Delancey Street',699,'closed',O('2023-05'),569,8)
s('W007',"Frankie's Java House",'restaurant',EM,'Pier 40','unsure',O('2023-05'),509,235,terrace=1,more='registered as Java House at Pier 40 since 2024-01; newest dated review found is 2024-10')
s('W007','The Bike Hut','shop',EM,'Pier 40','unsure',O('2023-05'),542,214,more='no city registration found under this name')
s('W000','Spinnaker Sailing','other',EM,'Pier 40','open',E('2025-12'),581,293)
s('W000','City Kayak','other',EM,'Pier 40','open',E('2025-11'),663,320)
s(None,"Red's Java House",'restaurant',EM,'Pier 30','open',O('2026-12'),984.4,-198,terrace=1)
if __name__=='__main__':
    # ---------- place each shop on a real street wall of its building
    AX={S2:('x',278),S3:('x',0),S4:('x',-277),BY:('z',-256),BR:('z',-63),TS:('z',129),KG:('z',250)}
    W=dict(restaurant=7.6,cafe=6.4,market=8,bank=8,bar=7,shop=7,gym=8,office=2.7,hotel=5,garage=6,club=6,salon=5.6,vacant=6.4,other=5.6,gallery=8)
    ed=collections.defaultdict(list);geo=[g for _,g,_ in ids]
    for i,b in enumerate(C['b']):
        es=[[e[0]/100,e[1]/100,e[2]/100,e[3]/100,e[4]] for e in b[8]];m=[]
        for e in es: # join straight runs
            if e[4] not in(1,2):m.append(None);continue
            if m and m[-1]:
                p=m[-1];a=math.atan2(p[3]-p[1],p[2]-p[0]);l=math.hypot(p[2]-p[0],p[3]-p[1]);d=abs(-(e[2]-p[0])*math.sin(a)+(e[3]-p[1])*math.cos(a))
                if p[4]==e[4] and math.hypot(p[2]-e[0],p[3]-e[1])<.02 and d<.05 and l>.5 and (e[2]-e[0])*math.cos(a)+(e[3]-e[1])*math.sin(a)>0:p[2],p[3]=e[2],e[3];continue
            m.append(e[:])
        ed[i]=[e for e in m if e and math.hypot(e[2]-e[0],e[3]-e[1])>2.4]
        g=geo[i];x0,z0,x1,z1=g.bounds;P=list(g.exterior.coords)
        for a,v in((0,-277),(0,0),(0,278),(1,-256),(1,-63),(1,129),(1,250)):
            lo,hi=(x0,x1) if a==0 else (z0,z1);sgn=1 if hi<v else -1 if lo>v else 0;f=hi if sgn>0 else lo
            if not sgn or abs(f-v)>40 or hi-lo<4:continue
            t=[p[1-a] for p in P if abs(p[a]-f)<1.7];real=sum(abs(e[3-a-0]-e[1-a]) for e in ed[i] if e[4]==2 and abs(e[a]-f)<1.7 and abs(e[a+2]-f)<1.7)
            if len(t)<3 or not 3.6<max(t)-min(t)<16 or real>.6*(max(t)-min(t)):continue
            u,w=min(t)+.05,max(t)-.05;up=(sgn>0)==(a==0) # outward normal is (dz,-dx)
            e=[f,u,f,w] if a==0 else [u,f,w,f]
            if not up:e=[e[2],e[3],e[0],e[1]]
            ed[i].append(e+[3])
    byid={}
    for i,(k,_,_) in enumerate(ids):
        if k:byid.setdefault(k,i)
    name={i:k for k,i in byid.items()}
    for d in json.load(open('dossier.json')): # bake.py loses some ids; find them again by position
        if d['id'] in byid:continue
        j=[j for j,g in enumerate(geo) if j not in name and g.buffer(1).contains(Point(d['x'],d['z']))]
        if j:byid[d['id']]=j[0];name[j[0]]=d['id']
    row=collections.defaultdict(list);bad=[]
    for q in S:
        p=Point(q['_x'],q['_z']);i=byid.get(q['building'])
        if i is None or geo[i].distance(p)>16:
            j=min(range(len(geo)),key=lambda j:geo[j].distance(p))
            if geo[j].distance(p)>14:bad.append((q['name'],q['building'],'no wall near',round(geo[j].distance(p))));continue
            if q['building']:print('moved',q['name'],q['building'],'->',name.get(j),round(geo[j].distance(p),1))
            i=j;q['building']=name.get(j)
        best=None
        for j in [i]+[j for j in range(len(geo)) if j!=i and geo[j].distance(p)<7]:
            for n,e in enumerate(ed[j]):
                L=math.hypot(e[2]-e[0],e[3]-e[1]);nx,nz=(e[3]-e[1])/L,-(e[2]-e[0])/L;c=LineString([e[:2],e[2:4]]).distance(p)+{2:0,1:4,3:1}[e[4]]+(3 if L<4 else 0)+(0 if j==i else 5)
                if q['street'] in AX:
                    a,v=AX[q['street']];mx,mz=(e[0]+e[2])/2,(e[1]+e[3])/2;f=(v-mx)*nx if a=='x' else (v-mz)*nz
                    if f<=0 or abs(nx if a=='x' else nz)<.7:c+=14
                if WATER.contains(Point((e[0]+e[2])/2+nx*1.5,(e[1]+e[3])/2+nz*1.5)):c+=30 # opens onto water
                if best is None or c<best[0]:best=(c,n,j)
        if best is None or best[0]>26:bad.append((q['name'],q['building'],'no street wall',best and round(best[0])));continue
        i=best[2];row[(i,best[1])].append(q)
        if best[0]>9:print('far',q['name'],q['building'],name.get(i),round(best[0],1),(q['_x'],q['_z']))
    out=[]
    for (i,n),L_ in row.items():
        e=ed[i][n];L=math.hypot(e[2]-e[0],e[3]-e[1]);ln=LineString([e[:2],e[2:4]]);nx,nz=(e[3]-e[1])/L,-(e[2]-e[0])/L
        # keep clear of ends that touch a neighbour standing further out
        lo,hi=.25,L-.25
        def clear(t):
            x,z=e[0]+(e[2]-e[0])*t/L+nx*1.6,e[1]+(e[3]-e[1])*t/L+nz*1.6;return all(not g.contains(Point(x,z)) for j,g in enumerate(geo) if j!=i)
        while lo<hi-3 and not clear(lo):lo+=.5
        while lo<hi-3 and not clear(hi):hi-=.5
        for q in L_:q['t']=ln.project(Point(q['_x'],q['_z']));q['w']=q['_w'] or W[q['kind']]
        L_.sort(key=lambda q:q['t']);G=.35
        while sum(max(2.4,q['w']*.42)+G for q in L_)-G>hi-lo and len(L_)>1:
            k=[q for q in L_ if q['kind']=='office'] or [q for q in L_ if q['kind']=='vacant'] or L_;k=k[-1];L_.remove(k);bad.append((k['name'],k['building'],'wall full'))
        tot=sum(q['w']+G for q in L_)-G;fit=min(1,(hi-lo)/tot)
        for q in L_:q['w']=round(q['w']*fit-(0 if fit==1 else .01),2)
        for q in L_:q['c']=min(max(q['t'],lo+q['w']/2),hi-q['w']/2)
        for _ in range(400):
            for a,b in zip(L_,L_[1:]):
                o=(a['w']+b['w'])/2+G-(b['c']-a['c'])
                if o>0:a['c']-=o/2;b['c']+=o/2
            for q in L_:q['c']=min(max(q['c'],lo+q['w']/2),hi-q['w']/2)
        for q in L_:
            t=q['c']/L;q['place']=dict(kind=e[4],x=round(e[0]+(e[2]-e[0])*t,2),z=round(e[1]+(e[3]-e[1])*t,2),yaw=round(math.atan2(nx,nz),4),w=q['w']);out.append(q)
            if abs(q['c']-q['t'])>9:print('shifted',q['name'],round(q['c']-q['t'],1))
    for b in bad:print('SKIP',*b)
    # shops whose wall has less than 1.2 m of pavement in the baked map: a map fault to report, not to hide
    thin=[]
    for q in out:
        p=q['place'];n=(math.sin(p['yaw']),math.cos(p['yaw']));d=next((k/10 for k in range(3,60) if not KERB.contains(Point(p['x']+n[0]*k/10,p['z']+n[1]*k/10))),6)
        if d<1.2:thin.append((q['name'],q['street'],round(p['x']),round(p['z']),d))
    print('no pavement in front:',thin)
    order={id(q):n for n,q in enumerate(S)};out.sort(key=lambda q:order[id(q)])
    # places already checked in the game stay as they are (the drawn walls of surveyed buildings are not all in the map outlines)
    if os.path.exists('out_shops.json') and not os.environ.get('REPLACE'):
        K=lambda q:(q['street'],str(q['number']),q['name'].lower());old={K(q):q for q in json.load(open('out_shops.json'))};have={id(q) for q in out}
        for q in S:
            o=old.get(K(q))
            if not o or not o.get('place'):continue
            q['building']=o['building'];q['place']=o['place']
            if id(q) not in have:out.append(q);print('kept from before',q['name'])
        out.sort(key=lambda q:order[id(q)])
    for q in out: # places set by hand after looking
        if q['_at']:q['place'].update(x=q['_at'][0],z=q['_at'][1])
    keep=['building','name','kind','street','number','status','sign','signtext','awning','terrace','ghost','src','checked','place']
    json.dump([{k:q[k] for k in keep} for q in out],open(os.environ.get('OUT','out_shops.json'),'w'),indent=0,ensure_ascii=False)
    print(len(S),'listed',len(out),'placed',collections.Counter(q['status'] for q in out),collections.Counter(q['kind'] for q in out))
