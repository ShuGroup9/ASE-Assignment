<?php
// Roundcube security settings for the live demo.

$config['product_name'] = 'EngageTrack Demo Mail';
$config['display_product_info'] = 0;
$config['support_url'] = '';
$config['use_https'] = true;
$config['session_samesite'] = 'Strict';
$config['session_lifetime'] = 20;
$config['x_frame_options'] = 'deny';
$config['login_autocomplete'] = 0;
$config['login_rate_limit'] = 3;
$config['log_logins'] = true;
$config['identities_level'] = 3;
$config['imap_conn_options'] = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]];
$config['smtp_conn_options'] = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]];
$config['enable_installer'] = false;
