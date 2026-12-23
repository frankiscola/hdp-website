-- mu-zero's logo has white lettering, so it needs the dark badge tile.
update public.teams set logo_bg = 'dark' where slug = 'mu-zero-hyperloop';
