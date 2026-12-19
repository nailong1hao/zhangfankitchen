import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SubPageHeader } from '../components/common/SubPageHeader';

interface CityEntry {
  name: string;
  shortName: string;
  initial: string;
  divisionType: string;
  provinceName: string;
  isDirect?: boolean;
}

interface ProvinceGroup {
  name: string;
  shortName: string;
  initial: string;
  divisionType: string;
  directSelectable?: boolean;
  cities: CityEntry[];
}

type RawCityTuple = [name: string, initial: string, divisionType?: string, customShort?: string];

interface RawProvinceDef {
  name: string;
  shortName: string;
  initial: string;
  divisionType: string;
  directSelectable?: boolean;
  cities: RawCityTuple[];
}

const RECENT_CITIES_KEY_PREFIX = 'zhangfan_recent_cities_v1';
const DEFAULT_RECENT_CITIES = ['北京', '杭州', '成都'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const HOT_CITIES = [
  '北京',
  '上海',
  '杭州',
  '成都',
  '广州',
  '深圳',
  '南京',
  '重庆',
  '西安',
  '武汉',
  '厦门',
  '长沙',
];

const RAW_PROVINCES: RawProvinceDef[] = [
  {
    name: '安徽省',
    shortName: '安徽',
    initial: 'A',
    divisionType: '省',
    cities: [
      ['合肥市', 'H'], ['芜湖市', 'W'], ['蚌埠市', 'B'], ['淮南市', 'H'],
      ['马鞍山市', 'M'], ['淮北市', 'H'], ['铜陵市', 'T'], ['安庆市', 'A'],
      ['黄山市', 'H'], ['滁州市', 'C'], ['阜阳市', 'F'], ['宿州市', 'S'],
      ['六安市', 'L'], ['亳州市', 'B'], ['池州市', 'C'], ['宣城市', 'X'],
    ],
  },
  {
    name: '澳门特别行政区',
    shortName: '澳门',
    initial: 'A',
    divisionType: '特别行政区',
    directSelectable: true,
    cities: [['澳门特别行政区', 'A', '特别行政区', '澳门']],
  },
  {
    name: '北京市',
    shortName: '北京',
    initial: 'B',
    divisionType: '直辖市',
    directSelectable: true,
    cities: [['北京市', 'B', '直辖市', '北京']],
  },
  {
    name: '重庆市',
    shortName: '重庆',
    initial: 'C',
    divisionType: '直辖市',
    directSelectable: true,
    cities: [['重庆市', 'C', '直辖市', '重庆']],
  },
  {
    name: '福建省',
    shortName: '福建',
    initial: 'F',
    divisionType: '省',
    cities: [
      ['福州市', 'F'], ['厦门市', 'X'], ['莆田市', 'P'], ['三明市', 'S'],
      ['泉州市', 'Q'], ['漳州市', 'Z'], ['南平市', 'N'], ['龙岩市', 'L'], ['宁德市', 'N'],
    ],
  },
  {
    name: '甘肃省',
    shortName: '甘肃',
    initial: 'G',
    divisionType: '省',
    cities: [
      ['兰州市', 'L'], ['嘉峪关市', 'J'], ['金昌市', 'J'], ['白银市', 'B'],
      ['天水市', 'T'], ['武威市', 'W'], ['张掖市', 'Z'], ['平凉市', 'P'],
      ['酒泉市', 'J'], ['庆阳市', 'Q'], ['定西市', 'D'], ['陇南市', 'L'],
      ['临夏回族自治州', 'L', '自治州', '临夏州'], ['甘南藏族自治州', 'G', '自治州', '甘南州'],
    ],
  },
  {
    name: '广东省',
    shortName: '广东',
    initial: 'G',
    divisionType: '省',
    cities: [
      ['广州市', 'G'], ['深圳市', 'S'], ['珠海市', 'Z'], ['汕头市', 'S'],
      ['佛山市', 'F'], ['韶关市', 'S'], ['江门市', 'J'], ['湛江市', 'Z'],
      ['茂名市', 'M'], ['肇庆市', 'Z'], ['惠州市', 'H'], ['梅州市', 'M'],
      ['汕尾市', 'S'], ['河源市', 'H'], ['阳江市', 'Y'], ['清远市', 'Q'],
      ['东莞市', 'D'], ['中山市', 'Z'], ['潮州市', 'C'], ['揭阳市', 'J'], ['云浮市', 'Y'],
    ],
  },
  {
    name: '广西壮族自治区',
    shortName: '广西',
    initial: 'G',
    divisionType: '自治区',
    cities: [
      ['南宁市', 'N'], ['柳州市', 'L'], ['桂林市', 'G'], ['梧州市', 'W'],
      ['北海市', 'B'], ['防城港市', 'F'], ['钦州市', 'Q'], ['贵港市', 'G'],
      ['玉林市', 'Y'], ['百色市', 'B'], ['贺州市', 'H'], ['河池市', 'H'],
      ['来宾市', 'L'], ['崇左市', 'C'],
    ],
  },
  {
    name: '贵州省',
    shortName: '贵州',
    initial: 'G',
    divisionType: '省',
    cities: [
      ['贵阳市', 'G'], ['六盘水市', 'L'], ['遵义市', 'Z'], ['安顺市', 'A'],
      ['毕节市', 'B'], ['铜仁市', 'T'],
      ['黔西南布依族苗族自治州', 'Q', '自治州', '黔西南州'],
      ['黔东南苗族侗族自治州', 'Q', '自治州', '黔东南州'],
      ['黔南布依族苗族自治州', 'Q', '自治州', '黔南州'],
    ],
  },
  {
    name: '海南省',
    shortName: '海南',
    initial: 'H',
    divisionType: '省',
    cities: [
      ['海口市', 'H'], ['三亚市', 'S'], ['三沙市', 'S'], ['儋州市', 'D'],
      ['琼海市', 'Q', '县级市'], ['文昌市', 'W', '县级市'], ['万宁市', 'W', '县级市'],
    ],
  },
  {
    name: '河北省',
    shortName: '河北',
    initial: 'H',
    divisionType: '省',
    cities: [
      ['石家庄市', 'S'], ['唐山市', 'T'], ['秦皇岛市', 'Q'], ['邯郸市', 'H'],
      ['邢台市', 'X'], ['保定市', 'B'], ['张家口市', 'Z'], ['承德市', 'C'],
      ['沧州市', 'C'], ['廊坊市', 'L'], ['衡水市', 'H'],
    ],
  },
  {
    name: '河南省',
    shortName: '河南',
    initial: 'H',
    divisionType: '省',
    cities: [
      ['郑州市', 'Z'], ['开封市', 'K'], ['洛阳市', 'L'], ['平顶山市', 'P'],
      ['安阳市', 'A'], ['鹤壁市', 'H'], ['新乡市', 'X'], ['焦作市', 'J'],
      ['濮阳市', 'P'], ['许昌市', 'X'], ['漯河市', 'L'], ['三门峡市', 'S'],
      ['南阳市', 'N'], ['商丘市', 'S'], ['信阳市', 'X'], ['周口市', 'Z'], ['驻马店市', 'Z'],
    ],
  },
  {
    name: '黑龙江省',
    shortName: '黑龙江',
    initial: 'H',
    divisionType: '省',
    cities: [
      ['哈尔滨市', 'H'], ['齐齐哈尔市', 'Q'], ['鸡西市', 'J'], ['鹤岗市', 'H'],
      ['双鸭山市', 'S'], ['大庆市', 'D'], ['伊春市', 'Y'], ['佳木斯市', 'J'],
      ['七台河市', 'Q'], ['牡丹江市', 'M'], ['黑河市', 'H'], ['绥化市', 'S'],
      ['大兴安岭地区', 'D', '地区', '大兴安岭'],
    ],
  },
  {
    name: '湖北省',
    shortName: '湖北',
    initial: 'H',
    divisionType: '省',
    cities: [
      ['武汉市', 'W'], ['黄石市', 'H'], ['十堰市', 'S'], ['宜昌市', 'Y'],
      ['襄阳市', 'X'], ['鄂州市', 'E'], ['荆门市', 'J'], ['孝感市', 'X'],
      ['荆州市', 'J'], ['黄冈市', 'H'], ['咸宁市', 'X'], ['随州市', 'S'],
      ['恩施土家族苗族自治州', 'E', '自治州', '恩施州'],
    ],
  },
  {
    name: '湖南省',
    shortName: '湖南',
    initial: 'H',
    divisionType: '省',
    cities: [
      ['长沙市', 'C'], ['株洲市', 'Z'], ['湘潭市', 'X'], ['衡阳市', 'H'],
      ['邵阳市', 'S'], ['岳阳市', 'Y'], ['常德市', 'C'], ['张家界市', 'Z'],
      ['益阳市', 'Y'], ['郴州市', 'C'], ['永州市', 'Y'], ['怀化市', 'H'],
      ['娄底市', 'L'], ['湘西土家族苗族自治州', 'X', '自治州', '湘西州'],
    ],
  },
  {
    name: '吉林省',
    shortName: '吉林',
    initial: 'J',
    divisionType: '省',
    cities: [
      ['长春市', 'C'], ['吉林市', 'J'], ['四平市', 'S'], ['辽源市', 'L'],
      ['通化市', 'T'], ['白山市', 'B'], ['松原市', 'S'], ['白城市', 'B'],
      ['延边朝鲜族自治州', 'Y', '自治州', '延边州'],
    ],
  },
  {
    name: '江苏省',
    shortName: '江苏',
    initial: 'J',
    divisionType: '省',
    cities: [
      ['南京市', 'N'], ['无锡市', 'W'], ['徐州市', 'X'], ['常州市', 'C'],
      ['苏州市', 'S'], ['南通市', 'N'], ['连云港市', 'L'], ['淮安市', 'H'],
      ['盐城市', 'Y'], ['扬州市', 'Y'], ['镇江市', 'Z'], ['泰州市', 'T'], ['宿迁市', 'S'],
    ],
  },
  {
    name: '江西省',
    shortName: '江西',
    initial: 'J',
    divisionType: '省',
    cities: [
      ['南昌市', 'N'], ['景德镇市', 'J'], ['萍乡市', 'P'], ['九江市', 'J'],
      ['新余市', 'X'], ['鹰潭市', 'Y'], ['赣州市', 'G'], ['吉安市', 'J'],
      ['宜春市', 'Y'], ['抚州市', 'F'], ['上饶市', 'S'],
    ],
  },
  {
    name: '辽宁省',
    shortName: '辽宁',
    initial: 'L',
    divisionType: '省',
    cities: [
      ['沈阳市', 'S'], ['大连市', 'D'], ['鞍山市', 'A'], ['抚顺市', 'F'],
      ['本溪市', 'B'], ['丹东市', 'D'], ['锦州市', 'J'], ['营口市', 'Y'],
      ['阜新市', 'F'], ['辽阳市', 'L'], ['盘锦市', 'P'], ['铁岭市', 'T'],
      ['朝阳市', 'C'], ['葫芦岛市', 'H'],
    ],
  },
  {
    name: '内蒙古自治区',
    shortName: '内蒙古',
    initial: 'N',
    divisionType: '自治区',
    cities: [
      ['呼和浩特市', 'H'], ['包头市', 'B'], ['乌海市', 'W'], ['赤峰市', 'C'],
      ['通辽市', 'T'], ['鄂尔多斯市', 'E'], ['呼伦贝尔市', 'H'], ['巴彦淖尔市', 'B'],
      ['乌兰察布市', 'W'], ['兴安盟', 'X', '盟', '兴安盟'], ['锡林郭勒盟', 'X', '盟', '锡林郭勒盟'],
    ],
  },
  {
    name: '宁夏回族自治区',
    shortName: '宁夏',
    initial: 'N',
    divisionType: '自治区',
    cities: [
      ['银川市', 'Y'], ['石嘴山市', 'S'], ['吴忠市', 'W'], ['固原市', 'G'], ['中卫市', 'Z'],
    ],
  },
  {
    name: '青海省',
    shortName: '青海',
    initial: 'Q',
    divisionType: '省',
    cities: [
      ['西宁市', 'X'], ['海东市', 'H'],
      ['海北藏族自治州', 'H', '自治州', '海北州'],
      ['海南藏族自治州', 'H', '自治州', '海南州'],
      ['玉树藏族自治州', 'Y', '自治州', '玉树州'],
      ['海西蒙古族藏族自治州', 'H', '自治州', '海西州'],
    ],
  },
  {
    name: '山东省',
    shortName: '山东',
    initial: 'S',
    divisionType: '省',
    cities: [
      ['济南市', 'J'], ['青岛市', 'Q'], ['淄博市', 'Z'], ['枣庄市', 'Z'],
      ['东营市', 'D'], ['烟台市', 'Y'], ['潍坊市', 'W'], ['济宁市', 'J'],
      ['泰安市', 'T'], ['威海市', 'W'], ['日照市', 'R'], ['临沂市', 'L'],
      ['德州市', 'D'], ['聊城市', 'L'], ['滨州市', 'B'], ['菏泽市', 'H'],
    ],
  },
  {
    name: '山西省',
    shortName: '山西',
    initial: 'S',
    divisionType: '省',
    cities: [
      ['太原市', 'T'], ['大同市', 'D'], ['阳泉市', 'Y'], ['长治市', 'C'],
      ['晋城市', 'J'], ['朔州市', 'S'], ['晋中市', 'J'], ['运城市', 'Y'],
      ['忻州市', 'X'], ['临汾市', 'L'], ['吕梁市', 'L'],
    ],
  },
  {
    name: '陕西省',
    shortName: '陕西',
    initial: 'S',
    divisionType: '省',
    cities: [
      ['西安市', 'X'], ['铜川市', 'T'], ['宝鸡市', 'B'], ['咸阳市', 'X'],
      ['渭南市', 'W'], ['延安市', 'Y'], ['汉中市', 'H'], ['榆林市', 'Y'],
      ['安康市', 'A'], ['商洛市', 'S'],
    ],
  },
  {
    name: '上海市',
    shortName: '上海',
    initial: 'S',
    divisionType: '直辖市',
    directSelectable: true,
    cities: [['上海市', 'S', '直辖市', '上海']],
  },
  {
    name: '四川省',
    shortName: '四川',
    initial: 'S',
    divisionType: '省',
    cities: [
      ['成都市', 'C'], ['自贡市', 'Z'], ['攀枝花市', 'P'], ['泸州市', 'L'],
      ['德阳市', 'D'], ['绵阳市', 'M'], ['广元市', 'G'], ['遂宁市', 'S'],
      ['内江市', 'N'], ['乐山市', 'L'], ['南充市', 'N'], ['眉山市', 'M'],
      ['宜宾市', 'Y'], ['广安市', 'G'], ['达州市', 'D'], ['雅安市', 'Y'],
      ['巴中市', 'B'], ['资阳市', 'Z'],
      ['阿坝藏族羌族自治州', 'A', '自治州', '阿坝州'],
      ['甘孜藏族自治州', 'G', '自治州', '甘孜州'],
      ['凉山彝族自治州', 'L', '自治州', '凉山州'],
    ],
  },
  {
    name: '台湾省',
    shortName: '台湾',
    initial: 'T',
    divisionType: '省',
    cities: [
      ['台北市', 'T', '市'], ['新北市', 'X', '市'], ['桃园市', 'T', '市'],
      ['台中市', 'T', '市'], ['台南市', 'T', '市'], ['高雄市', 'G', '市'],
      ['基隆市', 'J', '市'], ['新竹市', 'X', '市'], ['花莲县', 'H', '县', '花莲县'],
    ],
  },
  {
    name: '天津市',
    shortName: '天津',
    initial: 'T',
    divisionType: '直辖市',
    directSelectable: true,
    cities: [['天津市', 'T', '直辖市', '天津']],
  },
  {
    name: '西藏自治区',
    shortName: '西藏',
    initial: 'X',
    divisionType: '自治区',
    cities: [
      ['拉萨市', 'L'], ['日喀则市', 'R'], ['昌都市', 'C'], ['林芝市', 'L'],
      ['山南市', 'S'], ['那曲市', 'N'], ['阿里地区', 'A', '地区', '阿里地区'],
    ],
  },
  {
    name: '香港特别行政区',
    shortName: '香港',
    initial: 'X',
    divisionType: '特别行政区',
    directSelectable: true,
    cities: [['香港特别行政区', 'X', '特别行政区', '香港']],
  },
  {
    name: '新疆维吾尔自治区',
    shortName: '新疆',
    initial: 'X',
    divisionType: '自治区',
    cities: [
      ['乌鲁木齐市', 'W'], ['克拉玛依市', 'K'], ['吐鲁番市', 'T'], ['哈密市', 'H'],
      ['昌吉回族自治州', 'C', '自治州', '昌吉州'], ['喀什地区', 'K', '地区', '喀什地区'],
      ['伊犁哈萨克自治州', 'Y', '自治州', '伊犁州'], ['阿勒泰地区', 'A', '地区', '阿勒泰地区'],
    ],
  },
  {
    name: '云南省',
    shortName: '云南',
    initial: 'Y',
    divisionType: '省',
    cities: [
      ['昆明市', 'K'], ['曲靖市', 'Q'], ['玉溪市', 'Y'], ['保山市', 'B'],
      ['昭通市', 'Z'], ['丽江市', 'L'], ['普洱市', 'P'], ['临沧市', 'L'],
      ['大理白族自治州', 'D', '自治州', '大理州'],
      ['西双版纳傣族自治州', 'X', '自治州', '西双版纳'],
      ['迪庆藏族自治州', 'D', '自治州', '迪庆州'],
    ],
  },
  {
    name: '浙江省',
    shortName: '浙江',
    initial: 'Z',
    divisionType: '省',
    cities: [
      ['杭州市', 'H'], ['宁波市', 'N'], ['温州市', 'W'], ['嘉兴市', 'J'],
      ['湖州市', 'H'], ['绍兴市', 'S'], ['金华市', 'J'], ['衢州市', 'Q'],
      ['舟山市', 'Z'], ['台州市', 'T'], ['丽水市', 'L'],
    ],
  },
];

const PROVINCE_GROUPS: ProvinceGroup[] = RAW_PROVINCES.map((p) => ({
  name: p.name,
  shortName: p.shortName,
  initial: p.initial,
  divisionType: p.divisionType,
  directSelectable: p.directSelectable,
  cities: p.cities.map(([name, initial, divisionType = '地级市', customShort]) => ({
    name,
    shortName: customShort ?? name.replace(/(特别行政区|市)$/, ''),
    initial,
    divisionType,
    provinceName: p.name,
    isDirect: Boolean(p.directSelectable),
  })),
})).sort((a, b) => a.initial.localeCompare(b.initial) || a.name.localeCompare(b.name, 'zh-CN'));

const ALL_CITIES: CityEntry[] = PROVINCE_GROUPS.flatMap((g) => g.cities);

function getRecentCitiesStorageKey(userId?: string | null): string | null {
  const clean = userId?.trim();
  return clean ? `${RECENT_CITIES_KEY_PREFIX}:${clean}` : null;
}

function loadRecentCities(userId?: string | null): string[] {
  const key = getRecentCitiesStorageKey(userId);
  if (!key) return DEFAULT_RECENT_CITIES;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_RECENT_CITIES;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 5);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_RECENT_CITIES;
}

function saveRecentCity(userId: string | null | undefined, city: string): string[] {
  const prev = loadRecentCities(userId);
  const next = [city, ...prev.filter((c) => c !== city)].slice(0, 5);
  const key = getRecentCitiesStorageKey(userId);
  if (key) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export const CityPickerPage: React.FC = () => {
  const { authUser, profile, updateProfile, goBack, showToast } = useApp();

  const [query, setQuery] = useState('');
  const [browseMode, setBrowseMode] = useState<'province' | 'pinyin'>('province');
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [recentCities, setRecentCities] = useState<string[]>(() => loadRecentCities(authUser?.id));
  const [savingCity, setSavingCity] = useState<string | null>(null);

  useEffect(() => {
    setRecentCities(loadRecentCities(authUser?.id));
  }, [authUser?.id]);

  const currentProvince = useMemo(() => {
    const matched = PROVINCE_GROUPS.find((g) =>
      g.cities.some((c) => c.shortName === profile.city || c.name === profile.city)
    );
    return matched?.name ?? null;
  }, [profile.city]);

  const [expandedProvince, setExpandedProvince] = useState<string | null>(() => {
    const matched = PROVINCE_GROUPS.find((g) =>
      g.cities.some((c) => c.shortName === profile.city || c.name === profile.city)
    );
    if (!matched || matched.directSelectable) return '浙江省';
    return matched.name;
  });

  const listScrollRef = useRef<HTMLDivElement | null>(null);

  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;

  const searchResults = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return [];
    const exact: CityEntry[] = [];
    const partial: CityEntry[] = [];
    const byProvince: CityEntry[] = [];

    for (const group of PROVINCE_GROUPS) {
      const provMatch =
        group.name.toLowerCase().includes(q) ||
        group.shortName.toLowerCase().includes(q) ||
        group.initial.toLowerCase() === q;

      for (const city of group.cities) {
        const nameLower = city.name.toLowerCase();
        const shortLower = city.shortName.toLowerCase();
        if (nameLower === q || shortLower === q) {
          exact.push(city);
        } else if (
          nameLower.includes(q) ||
          shortLower.includes(q) ||
          city.initial.toLowerCase() === q
        ) {
          partial.push(city);
        } else if (provMatch) {
          byProvince.push(city);
        }
      }
    }
    return [...exact, ...partial, ...byProvince];
  }, [trimmedQuery]);

  const pinyinGroups = useMemo(() => {
    const map = new Map<string, CityEntry[]>();
    for (const letter of ALPHABET) {
      map.set(letter, []);
    }
    for (const city of ALL_CITIES) {
      const key = city.initial.toUpperCase();
      const bucket = map.get(key);
      if (bucket) bucket.push(city);
    }
    for (const [, bucket] of map) {
      bucket.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    }
    return map;
  }, []);

  const handleSelectCity = async (shortName: string) => {
    if (savingCity) return;
    const clean = shortName.replace(/(特别行政区|市)$/, '') || shortName;
    setSavingCity(clean);
    try {
      await updateProfile({ city: clean });
      setRecentCities(saveRecentCity(authUser?.id, clean));
      showToast(`已切换城市至「${clean}」，同步更新时令与美食推荐`, 'success');
      goBack();
    } catch {
      // AppContext 已提示错误并回滚原城市，留在当前页便于重试
    } finally {
      setSavingCity(null);
    }
  };

  const handleJumpToLetter = (letter: string) => {
    const cities = pinyinGroups.get(letter);
    if (!cities || cities.length === 0) return;

    setActiveLetter(letter);
    if (isSearching) setQuery('');
    setBrowseMode('pinyin');

    const scrollTarget = () => {
      const el = document.getElementById(`zf-city-letter-${letter}`);
      const container = listScrollRef.current;
      if (el && container) {
        const containerRect = container.getBoundingClientRect();
        const sectionRect = el.getBoundingClientRect();
        const top = container.scrollTop + (sectionRect.top - containerRect.top) - 8;
        container.scrollTop = Math.max(0, top);
      }
    };

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(scrollTarget);
    });
  };

  const handleSwitchBrowseMode = (mode: 'province' | 'pinyin') => {
    setBrowseMode(mode);
    setActiveLetter(null);
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
  };

  const isSelected = (nameOrShort: string) =>
    profile.city === nameOrShort || profile.city === nameOrShort.replace(/(特别行政区|市)$/, '');

  return (
    <div
      className="h-full w-full flex flex-col overflow-hidden bg-[#FAFAF6]"
      role="region"
      aria-label="选择城市"
    >
      <SubPageHeader
        title="选择城市"
        subtitle={currentProvince ? `当前位于 ${currentProvince}` : '按城市更新时令与好店'}
        onBack={goBack}
        rightSlot={
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11.5px] font-semibold whitespace-nowrap">
            <MapPin className="w-3 h-3 text-[#E99A68]" />
            <span>{profile.city}</span>
          </span>
        }
      />

      {/* 搜索栏 + 浏览模式切换 */}
      <div className="shrink-0 bg-[#FAFAF6] px-4 pt-3 pb-2.5 border-b border-[#E8EFE3] space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8A9185] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索城市、自治州或省份（如：杭州、四川、乌鲁木齐）"
            aria-label="搜索城市或省份"
            className="w-full bg-white border border-[#E8EFE3] focus:border-[#91A982] rounded-2xl pl-9 pr-9 py-2.5 text-[13px] text-[#42483F] placeholder:text-[#8A9185] focus:outline-none transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="w-7 h-7 rounded-full hover:bg-[#E8EFE3] text-[#687063] flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {!isSearching && (
          <div
            className="grid grid-cols-2 gap-1 p-1 bg-[#E8EFE3]/75 rounded-xl"
            role="tablist"
            aria-label="城市浏览方式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === 'province'}
              onClick={() => handleSwitchBrowseMode('province')}
              className={`py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-all ${
                browseMode === 'province'
                  ? 'bg-white text-[#42483F] shadow-xs'
                  : 'text-[#687063] hover:text-[#42483F]'
              }`}
            >
              按省份浏览（34 省级）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === 'pinyin'}
              onClick={() => handleSwitchBrowseMode('pinyin')}
              className={`py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-all ${
                browseMode === 'pinyin'
                  ? 'bg-white text-[#42483F] shadow-xs'
                  : 'text-[#687063] hover:text-[#42483F]'
              }`}
            >
              按拼音首字母浏览
            </button>
          </div>
        )}
      </div>

      {/* 主内容 + 右侧 A-Z 索引栏 */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div
          ref={listScrollRef}
          className="flex-1 min-w-0 overflow-y-auto no-scrollbar px-4 pt-3.5 pb-10 space-y-4"
        >
          {/* 非搜索状态：最近选择 + 热门城市 */}
          {!isSearching && (
            <>
              {recentCities.length > 0 && (
                <section aria-label="最近选择" className="space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-[#7A8375]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#42483F]">
                      <Clock className="w-3.5 h-3.5 text-[#E99A68]" />
                      <span>最近选择</span>
                    </span>
                    <span className="zf-num text-[11px]">{recentCities.length}/5</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentCities.map((city) => {
                      const active = isSelected(city);
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() => handleSelectCity(city)}
                          className={`px-3 py-1.5 rounded-xl text-[12.5px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                            active
                              ? 'bg-[#E8EFE3] border-[#91A982] text-[#42483F] font-semibold'
                              : 'bg-white border-[#E8EFE3] text-[#42483F] hover:border-[#91A982]/60'
                          }`}
                        >
                          <span>{city}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#5B7350]" />}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section aria-label="热门城市" className="space-y-2">
                <div className="flex items-center justify-between text-[12px] text-[#7A8375]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#42483F]">
                    <Flame className="w-3.5 h-3.5 text-[#E99A68]" />
                    <span>热门美食城市</span>
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {HOT_CITIES.map((city) => {
                    const active = isSelected(city);
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => handleSelectCity(city)}
                        className={`py-2 px-1 rounded-xl text-[12.5px] font-medium border text-center transition-all cursor-pointer truncate ${
                          active
                            ? 'bg-[#91A982] border-[#91A982] text-white font-semibold shadow-xs'
                            : 'bg-white border-[#E8EFE3] text-[#42483F] hover:border-[#91A982]/60'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* 搜索结果 */}
          {isSearching ? (
            <section aria-label="城市搜索结果" className="space-y-2.5">
              <div className="flex items-center justify-between text-[12px] text-[#7A8375]">
                <span>搜索「{trimmedQuery}」</span>
                <span className="zf-num">共 {searchResults.length} 条</span>
              </div>

              {searchResults.length === 0 ? (
                <div className="bg-white rounded-[20px] p-6 border border-[#E8EFE3] text-center space-y-2.5">
                  <p className="text-[13.5px] font-semibold text-[#42483F]">
                    未找到「{trimmedQuery}」匹配的城市
                  </p>
                  <p className="text-[12px] text-[#8A9185] leading-relaxed">
                    试试输入城市简称或省份名称，例如「杭州」「广东」「乌鲁木齐」。
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="px-4 py-1.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
                  >
                    清空搜索
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-[20px] border border-[#E8EFE3] divide-y divide-[#F0F4EC] overflow-hidden">
                  {searchResults.map((city) => {
                    const active = isSelected(city.shortName);
                    return (
                      <button
                        key={`${city.provinceName}::${city.name}`}
                        type="button"
                        onClick={() => handleSelectCity(city.shortName)}
                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active ? 'bg-[#E8EFE3]/80' : 'hover:bg-[#FAFAF6]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-[#42483F] truncate">
                            {city.name}
                          </div>
                          <div className="text-[11px] text-[#8A9185] mt-0.5">
                            {city.provinceName} · {city.divisionType}
                          </div>
                        </div>
                        {active ? (
                          <Check className="w-4 h-4 text-[#5B7350] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#B4BCA9] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          ) : browseMode === 'province' ? (
            /* 按 34 个省级行政区折叠浏览 */
            <section aria-label="按省级行政区浏览" className="space-y-2">
              <div className="flex items-center justify-between text-[12px] text-[#7A8375]">
                <span>全国 34 个省级行政区</span>
              </div>

              <div className="space-y-2">
                {PROVINCE_GROUPS.map((group) => {
                  const isDirect = Boolean(group.directSelectable);
                  const directCity = group.cities[0];
                  const isDirectActive = isDirect && directCity ? isSelected(directCity.shortName) : false;
                  const isExpanded = !isDirect && expandedProvince === group.name;
                  const hasActiveCity =
                    !isDirect && group.cities.some((c) => isSelected(c.shortName));

                  if (isDirect && directCity) {
                    return (
                      <button
                        key={group.name}
                        type="button"
                        onClick={() => handleSelectCity(directCity.shortName)}
                        className={`w-full rounded-[18px] border px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isDirectActive
                            ? 'bg-[#E8EFE3]/90 border-[#91A982]'
                            : 'bg-white border-[#E8EFE3] hover:border-[#91A982]/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-[#F7EFE8] text-[#A45D41] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {group.initial}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-bold text-[#42483F] truncate">
                              {group.name}
                            </div>
                            <div className="text-[11px] text-[#8A9185]">
                              {group.divisionType} · 直接选择
                            </div>
                          </div>
                        </div>
                        {isDirectActive ? (
                          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#5B7350] shrink-0">
                            <Check className="w-4 h-4" />
                            已选
                          </span>
                        ) : (
                          <span className="text-[12px] font-medium text-[#5B7350] shrink-0">
                            选择
                          </span>
                        )}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={group.name}
                      className={`rounded-[18px] border overflow-hidden transition-colors bg-white ${
                        hasActiveCity ? 'border-[#91A982]/70' : 'border-[#E8EFE3]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedProvince((prev) => (prev === group.name ? null : group.name))
                        }
                        className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[#FAFAF6]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-[#E8EFE3] text-[#5B7350] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {group.initial}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[14px] font-bold text-[#42483F] truncate">
                                {group.name}
                              </span>
                              {hasActiveCity && (
                                <span className="text-[10.5px] font-semibold text-[#5B7350] bg-[#E8EFE3] px-1.5 py-0.5 rounded-full shrink-0">
                                  当前所在
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#8A9185] zf-num">
                              {group.divisionType} · {group.cities.length} 个城市
                            </div>
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-[#5B7350] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#8A9185] shrink-0" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="border-t border-[#E8EFE3] bg-[#FAFAF6]/80 px-3 py-2.5">
                          <div className="grid grid-cols-2 gap-1.5">
                            {group.cities.map((city) => {
                              const active = isSelected(city.shortName);
                              return (
                                <button
                                  key={`${group.name}::${city.name}`}
                                  type="button"
                                  onClick={() => handleSelectCity(city.shortName)}
                                  className={`px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#E8EFE3] border-[#91A982] text-[#42483F]'
                                      : 'bg-white border-[#E8EFE3] hover:border-[#91A982]/60 text-[#42483F]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold truncate">
                                      {city.shortName}
                                    </div>
                                    <div className="text-[10px] text-[#8A9185] truncate">
                                      {city.divisionType}
                                    </div>
                                  </div>
                                  {active && (
                                    <Check className="w-3.5 h-3.5 text-[#5B7350] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            /* 按拼音 A–Z 浏览 */
            <section aria-label="按拼音浏览城市" className="space-y-3">
              <div className="flex items-center justify-between text-[12px] text-[#7A8375]">
                <span>全国城市拼音首字母</span>
                <span className="zf-num">共 {ALL_CITIES.length} 个城市</span>
              </div>

              {ALPHABET.map((letter) => {
                const cities = pinyinGroups.get(letter) ?? [];
                if (cities.length === 0) return null;
                return (
                  <div key={letter} id={`zf-city-letter-${letter}`} className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[13px] font-bold text-[#5B7350]">{letter}</span>
                      <span className="text-[11px] text-[#8A9185] zf-num">{cities.length} 个</span>
                    </div>
                    <div className="bg-white rounded-[18px] border border-[#E8EFE3] divide-y divide-[#F0F4EC] overflow-hidden">
                      {cities.map((city) => {
                        const active = isSelected(city.shortName);
                        return (
                          <button
                            key={`${city.provinceName}::${city.name}`}
                            type="button"
                            onClick={() => handleSelectCity(city.shortName)}
                            className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              active ? 'bg-[#E8EFE3]/80' : 'hover:bg-[#FAFAF6]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-bold text-[#42483F] truncate">
                                {city.name}
                              </div>
                              <div className="text-[11px] text-[#8A9185] truncate">
                                {city.provinceName} · {city.divisionType}
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 text-[#5B7350] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>

        {/* 右侧独立 A–Z 快速定位索引栏 */}
        <nav
          aria-label="A到Z拼音快速索引"
          className="shrink-0 w-7 py-2 pr-1 flex flex-col items-center justify-between overflow-y-auto no-scrollbar bg-[#FAFAF6] border-l border-[#E8EFE3]/70 select-none"
        >
          {ALPHABET.map((letter) => {
            const hasCities = (pinyinGroups.get(letter)?.length ?? 0) > 0;
            const isActive = browseMode === 'pinyin' && activeLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                disabled={!hasCities}
                onClick={() => handleJumpToLetter(letter)}
                aria-label={`定位到首字母 ${letter}`}
                className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center transition-colors shrink-0 ${
                  !hasCities
                    ? 'text-[#C8D0C3] opacity-45 cursor-not-allowed'
                    : isActive
                      ? 'bg-[#91A982] text-white cursor-pointer'
                      : 'text-[#5C6657] hover:bg-[#E8EFE3] cursor-pointer'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export default CityPickerPage;
