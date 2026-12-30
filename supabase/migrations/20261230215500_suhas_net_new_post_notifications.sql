-- SUHAS NET: notify a member's followers when a public post is published.
-- Existing notifications and delivery trigger remain intact.
ALTER TABLE public.suhas_notifications
  DROP CONSTRAINT IF EXISTS suhas_notifications_kind_check;
ALTER TABLE public.suhas_notifications
  ADD CONSTRAINT suhas_notifications_kind_check
  CHECK (kind = ANY (ARRAY[
    'friend_request','post_like','post_comment','message','software_update','new_post'
  ]::text[]));

CREATE OR REPLACE FUNCTION private.capture_suhas_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_recipient uuid;
  v_actor uuid;
  v_kind text;
  v_entity_type text;
  v_entity_id text;
  v_message text;
  v_row jsonb := to_jsonb(NEW);
  v_member record;
BEGIN
  IF TG_TABLE_NAME = 'suhas_friend_requests' THEN
    v_recipient := (v_row->>'recipient_id')::uuid;
    v_actor := (v_row->>'sender_id')::uuid;
    IF v_row->>'status' <> 'pending' THEN RETURN NEW; END IF;
    v_kind := 'friend_request';
    v_entity_type := 'friend_request';
    v_entity_id := v_row->>'id';
    v_message := 'sent you a friend request';
    IF v_recipient <> v_actor THEN
      INSERT INTO public.suhas_notifications(recipient_id,actor_id,kind,entity_type,entity_id,message)
      VALUES(v_recipient,v_actor,v_kind,v_entity_type,v_entity_id,v_message);
    END IF;
  ELSIF TG_TABLE_NAME = 'suhas_post_likes' THEN
    SELECT user_id INTO v_recipient FROM public.suhas_posts WHERE id = (v_row->>'post_id')::bigint;
    v_actor := (v_row->>'user_id')::uuid;
    v_kind := 'post_like';
    v_entity_type := 'post';
    v_entity_id := v_row->>'post_id';
    v_message := 'liked your post';
    IF v_recipient IS NOT NULL AND v_recipient <> v_actor THEN
      INSERT INTO public.suhas_notifications(recipient_id,actor_id,kind,entity_type,entity_id,message)
      VALUES(v_recipient,v_actor,v_kind,v_entity_type,v_entity_id,v_message);
    END IF;
  ELSIF TG_TABLE_NAME = 'suhas_post_comments' THEN
    SELECT user_id INTO v_recipient FROM public.suhas_posts WHERE id = (v_row->>'post_id')::bigint;
    v_actor := (v_row->>'user_id')::uuid;
    v_kind := 'post_comment';
    v_entity_type := 'post';
    v_entity_id := v_row->>'post_id';
    v_message := 'commented on your post';
    IF v_recipient IS NOT NULL AND v_recipient <> v_actor THEN
      INSERT INTO public.suhas_notifications(recipient_id,actor_id,kind,entity_type,entity_id,message)
      VALUES(v_recipient,v_actor,v_kind,v_entity_type,v_entity_id,v_message);
    END IF;
  ELSIF TG_TABLE_NAME = 'suhas_messages' THEN
    v_actor := (v_row->>'sender_id')::uuid;
    v_kind := 'message';
    v_entity_type := 'message';
    v_entity_id := v_row->>'id';
    v_message := 'sent you a message';
    FOR v_member IN
      SELECT user_id FROM public.suhas_conversation_members
      WHERE conversation_id = (v_row->>'conversation_id')::uuid AND user_id <> v_actor
    LOOP
      INSERT INTO public.suhas_notifications(recipient_id,actor_id,kind,entity_type,entity_id,message)
      VALUES(v_member.user_id,v_actor,v_kind,v_entity_type,v_entity_id,v_message);
    END LOOP;
  ELSIF TG_TABLE_NAME = 'suhas_posts' THEN
    v_actor := (v_row->>'user_id')::uuid;
    IF coalesce(v_row->>'audience','public') <> 'public' THEN RETURN NEW; END IF;
    v_kind := 'new_post';
    v_entity_type := 'post';
    v_entity_id := v_row->>'id';
    v_message := 'shared a new public post';
    FOR v_member IN
      SELECT follower_id
      FROM public.suhas_follows
      WHERE following_id = v_actor AND follower_id <> v_actor
    LOOP
      INSERT INTO public.suhas_notifications(recipient_id,actor_id,kind,entity_type,entity_id,message)
      VALUES(v_member.follower_id,v_actor,v_kind,v_entity_type,v_entity_id,v_message);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS suhas_notify_new_post ON public.suhas_posts;
CREATE TRIGGER suhas_notify_new_post
AFTER INSERT ON public.suhas_posts
FOR EACH ROW EXECUTE FUNCTION private.capture_suhas_notification();
