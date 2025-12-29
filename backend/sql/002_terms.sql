-- Relationship term labels for default language packs.

insert into public.relationship_terms (scheme_id, type_key, label, short_label, qualifiers)
select s.id, v.type_key, v.label, v.short_label, '{}'::jsonb
from public.relationship_schemes s
cross join (
  values
    ('parent', 'Parent', 'Parent'),
    ('child', 'Child', 'Child'),
    ('sibling', 'Sibling', 'Sibling'),
    ('spouse', 'Spouse', 'Spouse'),
    ('ancestor', 'Ancestor', 'Ancestor'),
    ('descendant', 'Descendant', 'Descendant'),
    ('grandparent', 'Grandparent', 'Grandparent'),
    ('grandchild', 'Grandchild', 'Grandchild'),
    ('cousin', 'Cousin', 'Cousin'),
    ('aunt_uncle', 'Aunt/Uncle', 'Aunt/Uncle'),
    ('niece_nephew', 'Niece/Nephew', 'Niece/Nephew'),
    ('in_law', 'In-law', 'In-law'),
    ('step_parent', 'Step parent', 'Step parent'),
    ('step_child', 'Step child', 'Step child'),
    ('half_sibling', 'Half sibling', 'Half sibling'),
    ('adoptive_parent', 'Adoptive parent', 'Adoptive parent'),
    ('adoptive_child', 'Adoptive child', 'Adoptive child')
) as v(type_key, label, short_label)
where s.name = 'western'
on conflict (scheme_id, type_key, qualifiers) do nothing;

insert into public.relationship_terms (scheme_id, type_key, label, short_label, qualifiers)
select s.id, v.type_key, v.label, v.short_label, '{}'::jsonb
from public.relationship_schemes s
cross join (
  values
    ('parent', 'తల్లిదండ్రులు', 'తల్లిదండ్రులు'),
    ('child', 'సంతానం', 'సంతానం'),
    ('sibling', 'సోదరుడు/సోదరి', 'సోదరుడు/సోదరి'),
    ('spouse', 'భార్య/భర్త', 'భార్య/భర్త'),
    ('ancestor', 'పూర్వీకులు', 'పూర్వీకులు'),
    ('descendant', 'వంశజులు', 'వంశజులు'),
    ('grandparent', 'తాత/అమ్మమ్మ', 'తాత/అమ్మమ్మ'),
    ('grandchild', 'మనవడు/మనవరాలు', 'మనవడు/మనవరాలు'),
    ('cousin', 'కజిన్', 'కజిన్'),
    ('aunt_uncle', 'మామ/అత్త', 'మామ/అత్త'),
    ('niece_nephew', 'మేనల్లుడు/మేనకోడలు', 'మేనల్లుడు/మేనకోడలు'),
    ('in_law', 'అత్తమామ బంధం', 'అత్తమామ బంధం'),
    ('step_parent', 'స్టెప్ తల్లిదండ్రులు', 'స్టెప్ తల్లిదండ్రులు'),
    ('step_child', 'స్టెప్ సంతానం', 'స్టెప్ సంతానం'),
    ('half_sibling', 'సగం సహోదరులు', 'సగం సహోదరులు'),
    ('adoptive_parent', 'దత్తత తల్లిదండ్రులు', 'దత్తత తల్లిదండ్రులు'),
    ('adoptive_child', 'దత్తత సంతానం', 'దత్తత సంతానం')
) as v(type_key, label, short_label)
where s.name = 'telugu'
on conflict (scheme_id, type_key, qualifiers) do nothing;

insert into public.relationship_terms (scheme_id, type_key, label, short_label, qualifiers)
select s.id, v.type_key, v.label, v.short_label, '{}'::jsonb
from public.relationship_schemes s
cross join (
  values
    ('parent', 'माता-पिता', 'माता-पिता'),
    ('child', 'संतान', 'संतान'),
    ('sibling', 'भाई/बहन', 'भाई/बहन'),
    ('spouse', 'पति/पत्नी', 'पति/पत्नी'),
    ('ancestor', 'पूर्वज', 'पूर्वज'),
    ('descendant', 'वंशज', 'वंशज'),
    ('grandparent', 'दादा-दादी', 'दादा-दादी'),
    ('grandchild', 'पोता/पोती', 'पोता/पोती'),
    ('cousin', 'चचेरा भाई/बहन', 'चचेरा भाई/बहन'),
    ('aunt_uncle', 'चाचा/चाची', 'चाचा/चाची'),
    ('niece_nephew', 'भतीजा/भतीजी', 'भतीजा/भतीजी'),
    ('in_law', 'ससुराल संबंध', 'ससुराल संबंध'),
    ('step_parent', 'सौतेले माता-पिता', 'सौतेले माता-पिता'),
    ('step_child', 'सौतेला बच्चा', 'सौतेला बच्चा'),
    ('half_sibling', 'सौतेला भाई/बहन', 'सौतेला भाई/बहन'),
    ('adoptive_parent', 'दत्तक माता-पिता', 'दत्तक माता-पिता'),
    ('adoptive_child', 'दत्तक संतान', 'दत्तक संतान')
) as v(type_key, label, short_label)
where s.name = 'indian'
on conflict (scheme_id, type_key, qualifiers) do nothing;

insert into public.relationship_terms (scheme_id, type_key, label, short_label, qualifiers)
select s.id, v.type_key, v.label, v.short_label, '{}'::jsonb
from public.relationship_schemes s
cross join (
  values
    ('parent', '父母', '父母'),
    ('child', '子女', '子女'),
    ('sibling', '兄弟姐妹', '兄弟姐妹'),
    ('spouse', '配偶', '配偶'),
    ('ancestor', '祖先', '祖先'),
    ('descendant', '后代', '后代'),
    ('grandparent', '祖父母', '祖父母'),
    ('grandchild', '孙子女', '孙子女'),
    ('cousin', '堂表兄弟姐妹', '堂表兄弟姐妹'),
    ('aunt_uncle', '叔叔/阿姨', '叔叔/阿姨'),
    ('niece_nephew', '侄子/侄女', '侄子/侄女'),
    ('in_law', '姻亲', '姻亲'),
    ('step_parent', '继父母', '继父母'),
    ('step_child', '继子女', '继子女'),
    ('half_sibling', '同父异母/同母异父', '同父异母/同母异父'),
    ('adoptive_parent', '养父母', '养父母'),
    ('adoptive_child', '养子女', '养子女')
) as v(type_key, label, short_label)
where s.name = 'chinese'
on conflict (scheme_id, type_key, qualifiers) do nothing;
