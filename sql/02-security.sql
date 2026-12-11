begin;
revoke all on schema gv from public,anon,authenticated;
alter table public.guru_signal enable row level security;
revoke all on public.guru_signal from public,anon,authenticated;
grant select on public.guru_signal to authenticated;
create function gv.allowed() returns boolean language sql stable security definer set search_path='' as $$select exists(select from gv.members where uid=auth.uid() and joined and not blocked)$$;
create function public.guru_member() returns boolean language sql stable security definer set search_path='' as $$select gv.allowed()$$;
create policy station_members on public.guru_signal for select to authenticated using(public.guru_member());
alter publication supabase_realtime add table public.guru_signal;
do $$declare t text;begin foreach t in array array['members','config','posts','comments','reactions','answers','moods'] loop execute format('alter table gv.%I enable row level security',t);end loop;end$$;
create function public.join_station(code text default '') returns boolean language plpgsql security definer set search_path='' as $$
declare m gv.members; secret text;
begin
 if auth.uid() is null then return false;end if;
 insert into gv.members(uid) values(auth.uid()) on conflict do nothing;
 select * into m from gv.members where uid=auth.uid() for update;
 if m.blocked then return false;end if;
 if m.joined then return true;end if;
 select c.code into secret from gv.config c where id=1;
 if m.attempts>=6 and m.attempt_at>now()-interval '10 minutes' then return false;end if;
 if m.admin or (secret is not null and secret=extensions.crypt(left(code,128),secret)) then
 update gv.members set joined=true,attempts=0 where uid=m.uid;return true;end if;
 if code<>'' then update gv.members set attempts=case when attempt_at>now()-interval '10 minutes' then attempts+1 else 1 end,attempt_at=now() where uid=m.uid;end if;
 return false;
end$$;
create function gv.card(p gv.posts) returns jsonb language sql stable set search_path='' as $$
select (to_jsonb(p)-'uid')||jsonb_build_object('mine',coalesce(p.uid=auth.uid(),false),'reactions',coalesce((select jsonb_object_agg(emoji,n) from(select emoji,count(*) n from gv.reactions where post=p.id group by emoji)s),'{}'),'myReactions',coalesce((select jsonb_agg(emoji) from gv.reactions where post=p.id and uid=auth.uid()),'[]'),'comments',coalesce((select jsonb_agg(to_jsonb(c) order by id) from(select id,parent,sender,body,approved from gv.comments where post=p.id and (approved or uid=auth.uid() or exists(select from gv.members where uid=auth.uid() and admin)) order by id desc limit 40)c),'[]'))$$;
create function public.station_view(f text default 'latest',pg int default 0,nick text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m gv.members;c gv.config;result jsonb;
begin
 if not gv.allowed() then raise exception 'Cần mã truy cập văn phòng.';end if;
 select * into m from gv.members where uid=auth.uid();select * into c from gv.config where id=1;
 select jsonb_build_object('uid',m.uid,'admin',m.admin,'dj',coalesce(m.dj=gv.today() and (c.settings->'features')?'dj',false),'settings',c.settings,'day',gv.today(),
 'current',(select gv.card(p) from gv.posts p where id=c.current_id),'playing',c.playing and c.lease>now(),'pos',c.pos,'duration',c.duration,'synced',c.synced,
 'used',(select count(*) from gv.posts where uid=m.uid and day=gv.today() and kind<>'confession'),
 'queueCount',(select count(*) from gv.posts where status='ready' and day=gv.today()),
 'messages',case when f='messages' then (select coalesce(jsonb_agg(to_jsonb(messages) order by id desc),'[]') from(select cm.id,cm.body,cm.approved,sp.title from gv.comments cm join gv.posts sp on sp.id=cm.post where cm.uid=m.uid order by cm.id desc limit 12 offset greatest(0,least(pg,100000))*12) messages) end,
 'queue',coalesce((select jsonb_agg(gv.card(p) order by rank,id) from(select * from gv.posts where day=gv.today() and status='ready' order by rank,id limit 200)p),'[]'),
 'moods',coalesce((select jsonb_object_agg(mood,n) from(select mood,count(*) n from gv.moods where day=gv.today() group by mood)s),'{}'),
 'myMood',(select mood from gv.moods where day=gv.today() and uid=m.uid),
 'myAnswer',(select body from gv.answers where day=gv.today() and uid=m.uid and question=c.settings->>'question'),
 'answers',case when m.admin then (select jsonb_agg(body) from(select body from gv.answers where day=gv.today() and question=c.settings->>'question' limit 100)x) end,
 'feed',coalesce((select jsonb_agg(gv.card(p.rowdata) order by p.score desc,p.id desc) from(
 select a as rowdata,a.id,case when f='popular' then (select count(*) from gv.reactions where post=a.id) else 0 end score from gv.posts a
 where (status not in ('pending','rejected') or uid=m.uid or m.admin)
 and case f when 'mine' then uid=m.uid when 'liked' then exists(select from gv.reactions where post=a.id and uid=m.uid and emoji='❤️') when 'gift' then nick<>'' and lower(recipient)=lower(nick) when 'played' then status='played' and (ended at time zone 'Asia/Ho_Chi_Minh')::date=gv.today() when 'ready' then status='ready' and day=gv.today() when 'review' then m.admin and status='pending' when 'history' then m.admin and started is not null else true end
 order by score desc,a.id desc limit 12 offset (greatest(0,least(pg,100000))*12))p),'[]'),
 'pendingComments',case when m.admin then (select jsonb_agg(to_jsonb(z)) from(select id,body,sender from gv.comments where not approved order by id limit 50)z) end,
 'stats',(select jsonb_build_object('orders',count(*) filter(where day=gv.today()),'pending',count(*) filter(where status='pending'),'played',count(*) filter(where day=gv.today() and status='played'),'reactions',(select count(*) from gv.reactions where day=gv.today())) from gv.posts),
 'activity',case when m.admin then (select jsonb_agg(to_jsonb(z)) from(select day,count(*) n from gv.posts where day>=gv.today()-30 group by day order by day)z) end
 ) into result;
 if f='top' and (c.settings->'features')?'top' then
 result:=result||jsonb_build_object('top',(select jsonb_object_agg(cat,items) from (
 select cat,(select jsonb_agg(to_jsonb(k)) from(select label,sum(n) n from(
 select case when cat in ('member','social') then p.sender else lower(p.title) end label,
 case when cat in ('orders','member') then 1 else (select count(*) from gv.reactions r where post=p.id and (cat<>'today' or r.day=gv.today()) and r.day>=gv.today()-6) end n
 from gv.posts p where status not in ('pending','rejected') and kind<>'confession' and (cat not in ('member','social') or sender not in ('Ẩn danh','Auto DJ')) and (cat not in ('member','orders') or day>=gv.today()-6))s group by label having sum(n)>0 order by n desc,label limit 10)k) items from unnest(array['today','week','orders','member','social'])cat)t));
 end if;return result;
end$$;
create function public.station_action(op text,d jsonb default '{}') returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c gv.config;p gv.posts; i bigint:=(d->>'id')::bigint; k text:=coalesce(d->>'kind','song'); name text:=coalesce(nullif(trim(left(d->>'sender',60)),''),'Ẩn danh'); label text:=trim(left(d->>'title',160));v text:=nullif(d->>'video',''); e text:=d->>'emoji'; msg text:=trim(left(d->>'body',600));
begin
 if not gv.allowed() then raise exception 'Phiên không có quyền truy cập.';end if;
 perform 1 from gv.members where uid=u for update;
 if exists(select from gv.members where uid=u and last_action>clock_timestamp()-interval '0.7 seconds') then raise exception 'Bạn thao tác nhanh quá. Hãy thử lại.';end if;
 update gv.members set last_action=clock_timestamp() where uid=u;
 select * into c from gv.config where id=1 for share;
 if i is not null then select * into p from gv.posts where id=i for update;end if;
 if op in ('order','edit') then
 if not (c.settings->>'open')::boolean then raise exception 'Trạm đang đóng order.';end if;
 if k not in ('song','birthday','deal','confession') or (k<>'song' and not ((c.settings->'features')?k)) then raise exception 'Tính năng đã tắt.';end if;
 if coalesce(label,'')='' or (v is not null and v!~'^[a-zA-Z0-9_-]{11}$') then raise exception 'Kiểm tra tên bài và link YouTube.';end if;
 if k='confession' then name:='Ẩn danh';v:=null;end if;
 if op='order' then
 if (select count(*) from gv.posts where uid=u and day=gv.today() and kind<>'confession') >= (c.settings->>'limit')::int and (c.settings->>'limit')::int>0 and k<>'confession' then raise exception 'Đã hết lượt order hôm nay.';end if;
 if (select count(*) from gv.posts where uid=u and created>now()-interval '5 minutes')>=12 then raise exception 'Vui lòng quay lại sau ít phút.';end if;
 insert into gv.posts(uid,sender,title,artist,video,recipient,note,mood,kind,status,rank) values(u,name,label,left(d->>'artist',100),v,left(d->>'recipient',80),left(d->>'note',600),left(d->>'mood',60),k,case when k<>'confession' and (c.settings->>'autoapprove')::boolean then 'ready' else 'pending' end,extract(epoch from clock_timestamp())::bigint);
 elsif p.uid=u and p.status='pending' and p.kind=k then update gv.posts set sender=name,title=label,video=v,artist=left(d->>'artist',100),recipient=left(d->>'recipient',80),note=left(d->>'note',600),mood=left(d->>'mood',60) where id=i;
 else raise exception 'Chỉ sửa được order của bạn đang chờ duyệt.';end if;
 elsif op='cancel' and p.uid=u and p.status='pending' then delete from gv.posts where id=i;
 elsif op='mood' and length(d->>'mood') between 1 and 60 then insert into gv.moods(uid,mood) values(u,d->>'mood') on conflict(uid,day) do update set mood=excluded.mood;
 elsif op='answer' and (c.settings->'features')?'question' and length(msg)>0 then insert into gv.answers(uid,question,body) values(u,c.settings->>'question',msg) on conflict(uid,day,question) do update set body=excluded.body;
 elsif p.status not in ('pending','rejected') and op='react' and e=any(array['❤️','🔥','😂','🎉','🥰','👏','vote']) then
 if coalesce((d->>'on')::boolean,true) then insert into gv.reactions(post,uid,emoji) values(i,u,e) on conflict do nothing;else delete from gv.reactions where post=i and uid=u and emoji=e;end if;
 elsif p.status not in ('pending','rejected') and op='comment' and length(msg)>0 then
 if d->>'parent' is not null and not exists(select from gv.comments where id=(d->>'parent')::bigint and post=i and approved) then raise exception 'Phản hồi không hợp lệ.';end if;
 insert into gv.comments(post,uid,sender,body,parent,approved) values(i,u,name,msg,(d->>'parent')::bigint,(c.settings->>'autoapprove')::boolean);
 else raise exception 'Thao tác không hợp lệ.';end if;
 update public.guru_signal set revision=revision+1 where id=1;
end$$;
create function public.studio_action(op text,d jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare m gv.members;c gv.config;p gv.posts;i bigint:=(d->>'id')::bigint; device_id uuid:=(d->>'device')::uuid; video_id text; list jsonb; localtime_v timestamp:=now() at time zone 'Asia/Ho_Chi_Minh'; slots jsonb;
begin
 if not gv.allowed() then raise exception 'Vui lòng đăng nhập.';end if;
 select * into m from gv.members where uid=auth.uid();
 select * into c from gv.config where id=1 for update;
 if not m.admin and not(coalesce(m.dj=gv.today(),false) and ((c.settings->'features')?'dj') and op in ('first','votes','shuffle','move')) then raise exception 'Bạn không có quyền thực hiện.';end if;
 if op in ('next','finish','sync','error','release','replay') and (device_id is null or device_id is distinct from c.device or coalesce(c.lease<now(),true)) then raise exception 'Phiên phát đã hết hạn.';end if;
 if op='claim' then
 if device_id is null or (c.device is distinct from device_id and c.lease>now()) then raise exception 'Một thiết bị khác đang phát nhạc.';end if;
 update gv.config set device=device_id,lease=now()+interval '50 seconds',playing=false,synced=now() where id=1;
 elsif op='release' then update gv.config set playing=false,lease=null,device=null where id=1;
 elsif op='sync' then
 if i is distinct from c.current_id then return 'false';end if;
 update gv.config set pos=greatest(0,(d->>'pos')::float),duration=greatest(0,(d->>'duration')::float),playing=(d->>'playing')::boolean,synced=now(),lease=now()+interval '50 seconds' where id=1;
 if c.playing is not distinct from (d->>'playing')::boolean and abs(c.pos+case when c.playing then extract(epoch from(now()-c.synced)) else 0 end-coalesce((d->>'pos')::float,0))<4 then return 'true';end if;
 elsif op in ('next','finish','error','replay') then
 if i is distinct from c.current_id then return 'false';end if;
 if op='replay' or (op='finish' and (c.settings->>'repeat')::boolean) then update gv.config set pos=0,synced=now() where id=1;
 else
 update gv.posts set status=case when op='error' then 'failed' else 'played' end,ended=now() where id=c.current_id;
 update gv.config set current_id=null,playing=false,pos=0,duration=0,synced=now(),lease=now()+interval '50 seconds' where id=1;
 slots:=coalesce(c.settings->'weekly'->(extract(isodow from localtime_v)::int::text),c.settings->'slots');
 if (op='next' or (c.settings->>'autodj')::boolean) and
 (op='next' or not (c.settings->>'schedule')::boolean or (((c.settings->'days')@>jsonb_build_array(extract(isodow from localtime_v)::int)) and not((c.settings->'holidays')?gv.today()::text) and exists(select from jsonb_array_elements(slots) s where to_char(localtime_v,'HH24:MI')>=s->>0 and to_char(localtime_v,'HH24:MI')<s->>1))) then
 select * into p from gv.posts where day=gv.today() and status='ready' and video is not null order by rank,id limit 1;
 list:=c.settings->'playlist';
 if p.id is null and (c.settings->>'autodj')::boolean and jsonb_array_length(list)>0 then
 video_id:=list->>(c.fallback_index%jsonb_array_length(list));
 if video_id ~ '^[a-zA-Z0-9_-]{11}$' and not exists(select from gv.posts where video=video_id and status='failed' and ended>now()-interval '30 minutes') then
 insert into gv.posts(sender,title,video,status) values('Auto DJ','Playlist của trạm',video_id,'ready') returning * into p;
 end if;
 update gv.config set fallback_index=fallback_index+1 where id=1;end if;
 if p.id is not null then update gv.posts set status='playing',started=now() where id=p.id;update gv.config set current_id=p.id where id=1;end if;
 end if;end if;
 elsif op='approve' then update gv.posts set status=case when kind='confession' then 'published' else 'ready' end where status='pending' and id in(select value::bigint from jsonb_array_elements_text(d->'ids'));
 elsif op='reject' then update gv.posts set status='rejected' where id=i and status in ('ready','pending');
 elsif op='delete' then if i=c.current_id then raise exception 'Hãy chuyển bài trước khi xóa.';end if;delete from gv.posts where id=i;
 elsif op='modify' and length(trim(d->>'title'))>0 then update gv.posts set title=left(trim(d->>'title'),160),artist=left(d->>'artist',100),video=nullif(d->>'video',''),note=left(d->>'note',600),recipient=left(d->>'recipient',80) where id=i;
 elsif op='add' and length(trim(d->>'title'))>0 then insert into gv.posts(uid,sender,title,artist,video,status,rank) values(m.uid,'DJ Studio',left(d->>'title',160),left(d->>'artist',100),nullif(d->>'video',''),'ready',extract(epoch from now())::bigint);
 elsif op='first' then update gv.posts set rank=(select coalesce(min(rank),0)-1 from gv.posts where day=gv.today() and status='ready') where id=i and status='ready' and day=gv.today();
 elsif op='move' then
 with ordered as(select id,row_number() over(order by rank,id)*2 r from gv.posts where day=gv.today() and status='ready')
 update gv.posts song set rank=o.r from ordered o where song.id=o.id;
 update gv.posts set rank=(select rank-1 from gv.posts where id=(d->>'before')::bigint and day=gv.today() and status='ready') where id=i and day=gv.today() and status='ready';
 elsif op='votes' then
 with sorted as(select song.id,row_number() over(order by (select count(*) from gv.reactions r where r.post=song.id and emoji='vote') desc,song.id) n from gv.posts song where day=gv.today() and status='ready') update gv.posts set rank=n from sorted where gv.posts.id=sorted.id;
 elsif op='shuffle' and ((c.settings->'features')?'lucky') then update gv.posts set rank=(select coalesce(min(rank),0)-1 from gv.posts where day=gv.today()) where id=(select id from gv.posts where status='ready' and day=gv.today() order by random() limit 1);
 elsif op='moderate' then if (d->>'approve')::boolean then update gv.comments set approved=true where id=i;else delete from gv.comments where id=i;end if;
 elsif op='settings' then
 if d?'limit' and (d->>'limit')::int not between 0 and 999 then raise exception 'Giới hạn từ 0 đến 999.';end if;
 update gv.config set settings=settings||d where id=1;
 elsif op='delegate' then update gv.members set dj=gv.today() where uid=(d->>'uid')::uuid and joined and not blocked;if not found then raise exception 'Không tìm thấy thành viên.';end if;
 elsif op='block' then update gv.members set blocked=true where uid=(select uid from gv.posts where id=i) and not admin;
 elsif op='export' then return coalesce((select jsonb_agg(to_jsonb(z)-'uid') from(select * from gv.posts where id>coalesce((d->>'after')::bigint,0) order by id limit 300)z),'[]');
 else raise exception 'Thao tác không hợp lệ.';end if;
 update public.guru_signal set revision=revision+1 where id=1;return 'true';
end$$;
revoke all on function public.join_station(text),public.station_action(text,jsonb),public.station_view(text,int,text),public.studio_action(text,jsonb),public.guru_member() from public,anon;
grant execute on function public.join_station(text),public.station_action(text,jsonb),public.station_view(text,int,text),public.studio_action(text,jsonb),public.guru_member() to authenticated;
commit;
