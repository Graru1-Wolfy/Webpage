/* Jump HUB — Fancy BCheck LIS decoder
 * Ported from https://github.com/bjorn-martinsson/Fancy-BCheck (MIT © bjorn-martinsson / SUthrey)
 * Binary height shards fetched on demand from GitHub Pages — not vendored (~122MB / 3104 files).
 */

const LIS_CDN = "https://bjorn-martinsson.github.io/Fancy-BCheck";
const heightCache = new Map();

const RECORD_SIZE = 92;

const FLAG_NAMES = [

    "STOCK",
    "ORIG",
    "MANG",
    "BOUNCE",
    "BHOP",
    "JB",
    "SIMPLE",
    "CONIST",
    "NOMOVEMENTBIND",
    "NOACTIONBIND",
    "ABOUNCE",
    "ASBOUNCE",
    "ASTANDBOUNCE",
    "ASSTANDBOUNCE",
    "FABOUNCE",
    "FASBOUNCE",
    "FASTANDBOUNCE",
    "FASSTANDBOUNCE",
    "HEIGHT",
    "DIST",
    "SPEED",
    "COMPACT",
    "QUICK",
    "STANDBOUNCE",
    "PB",
    "JBPB",
    "SBOUNCE",
    "SPB",
    "SJBPB",
    "SSTANDBOUNCE",
    "CROUCHED",
    "NOMOVING",
    "DIAGONAL",
    "MOVEUP",
    "STRAFE",
    "SHOTGUN",
    "ZEROROCKET",
    "ONEROCKET",
    "TWOTHREEROCKETS",
    "JS",
    "JDS",
    "CTAP_JDS",
    "ONETICK",
    "TWOTICK"
];

function decodeSetup(view, offset) {
    let cursor = offset;
    let flag = 0;
    let moving_bind = {};
    let action_bind = {};

    const setup = {};

    setup.ID =
        view.getBigUint64(
            cursor,
            true
        );

    cursor += 8;

    setup.launcher =
        view.getUint8(cursor++);

    setup.start_moving =
        view.getUint8(cursor++);

    setup.start_action =
        view.getUint8(cursor++);

    setup.num_rockets =
        view.getUint8(cursor++);
    
    setup.tick_delay_auto_bounce =
        view.getUint8(cursor++);

    setup.tick_delay_auto_synced_bounce =
        view.getUint8(cursor++);

    setup.tick_delay_auto_standing_bounce =
        view.getUint8(cursor++);

    setup.tick_delay_auto_synced_standing_bounce =
        view.getUint8(cursor++);

    setup.bounce_flag = 
        view.getUint8(cursor++);
    
    setup.standing_bounce_flag = 
        view.getUint8(cursor++);
    
    setup.rocket_fired_crouched_flag = 
        view.getUint8(cursor++);
    
    setup.rocket_hit_crouched_flag =
        view.getUint8(cursor++);
    
    for (const flag of FLAG_NAMES) {

        setup[flag] =
            view.getUint8(
                cursor++
            );

    }

    setup.speeds = [];

    for (let i = 0; i < 7; i++) {

        setup.speeds.push(

            view.getUint32(
                cursor,
                true
            ) / 100

        );

        cursor += 4;
    }
    setup.speeds = setup.speeds.slice(0, setup.num_rockets + 1);

    // Create JSON structure
    
    // id
    setup.id = setup.ID;

    // launcher
    if (setup.num_rockets == 0) {
        setup.launcher = "any launcher";
    } else {
        switch (setup.launcher) {
            case 0:
                setup.launcher = "stock";
                break;
            case 1:
                setup.launcher = "original";
                break;
            case 2:
                setup.launcher = "mangler";
                break;
        }
    }

    // rocketCount, rocketSpeeds
    setup.rocketCount = setup.num_rockets;
    setup.rocketSpeeds = setup.speeds;
    
    // techniques:
    // bounce
    flag = setup.bounce_flag;
    setup.techniques = {};
    setup.techniques.bounce = {
        possible: !!(flag & 1),
        automatic: !!(flag & 2),
        fullyAutomaticCrouched: !!(flag & 4),
        fullyAutomaticStanding: !!(flag & 8)
    }
    setup.techniques.bounce.fullyAutomatic = setup.techniques.bounce.fullyAutomaticCrouched || setup.techniques.bounce.fullyAutomaticStanding;
    
    // synced bounce
    setup.techniques.syncedBounce = {
        possible: !!(flag & 16),
        automatic: !!(flag & 32),
        fullyAutomaticCrouched: !!(flag & 64),
        fullyAutomaticStanding: !!(flag & 128)
    }
    setup.techniques.syncedBounce.fullyAutomatic = setup.techniques.syncedBounce.fullyAutomaticCrouched || setup.techniques.syncedBounce.fullyAutomaticStanding;

    // Bhop
    // standing bounce
    setup.techniques.bhop = {
        possible: false,
    }
    if (setup.BHOP >= 128) {
        setup.techniques.bhop.possible = true;
    }
    
    // jumpbug
    // standing bounce
    setup.techniques.jumpbug = {
        possible: false,
    }
    if (setup.JB >= 128) {
        setup.techniques.jumpbug.possible = true;
    }

    
    // power bounce
    setup.techniques.pb = {
        possible: false,
    }
    if (setup.PB >= 128) {
        setup.techniques.pb.possible = true;
    }
    
    // synced power bounce
    setup.techniques.spb = {
        possible: false,
    }
    if (setup.SPB >= 128) {
        setup.techniques.spb.possible = true;
    }
    
    // jb power bounce
    setup.techniques.jbpb = {
        possible: false,
    }
    if (setup.JBPB >= 128) {
        setup.techniques.jbpb.possible = true;
    }
    
    // synced jb power bounce
    setup.techniques.sjbpb = {
        possible: false,
    }
    if (setup.SJBPB >= 128) {
        setup.techniques.sjbpb.possible = true;
    }


    // standing bounce
    
    
    flag = setup.standing_bounce_flag;
    setup.techniques.standingBounce = {
        possible: !!(flag & 1),
        automatic: !!(flag & 2),
        fullyAutomaticCrouched: !!(flag & 4),
        fullyAutomaticStanding: !!(flag & 8)
    }
    setup.techniques.standingBounce.fullyAutomatic = setup.techniques.standingBounce.fullyAutomaticCrouched || setup.techniques.standingBounce.fullyAutomaticStanding;
    
    // synced standing bounce
    setup.techniques.syncedStandingBounce = {
        possible: !!(flag & 16),
        automatic: !!(flag & 32),
        fullyAutomaticCrouched: !!(flag & 64),
        fullyAutomaticStanding: !!(flag & 128)
    }
    setup.techniques.syncedStandingBounce.fullyAutomatic = setup.techniques.syncedStandingBounce.fullyAutomaticCrouched || setup.techniques.syncedStandingBounce.fullyAutomaticStanding;

    // name
    // description
    // code
    moving_bind = {}
    
    if (setup.start_action != 1) {
        // uncrouched starts
        switch (setup.start_moving) {
            case 0:
                moving_bind.name = "Stand still.";
                moving_bind.description = "Start uncrouched, not moving.";
                moving_bind.code = "alias +walk \"\";\nalias -walk \"\";";
                break;
            case 1:
                moving_bind.name = "Walk forward.";
                moving_bind.description = "Start walking forwards while uncrouched.";
                moving_bind.code = "alias +walk \"+forward\";\nalias -walk \"-forward -1\";";
                break;
            case 2:
                moving_bind.name = "Walk back.";
                moving_bind.description = "Start walking backwards while uncrouched.";
                moving_bind.code = "alias +walk \"+back\";\nalias -walk \"-back -1\";";
                break;
            case 3:
                moving_bind.name = "Walk left.";
                moving_bind.description = "Start walking left while uncrouched.";
                moving_bind.code = "alias +walk \"+moveleft\";\nalias -walk \"-moveleft -1\";"
                break;
            case 4:
                moving_bind.name = "Walk right.";
                moving_bind.description = "Start walking right while uncrouched.";
                moving_bind.code = "alias +walk \"+moveright\";\nalias -walk \"-moveright -1\";";
                break;
            case 5:
                moving_bind.name = "Walk forward + left.";
                moving_bind.description = "Start walking diagonally forwards + left while uncrouched.";
                moving_bind.code = "alias +walk \"+forward; +moveleft\";\nalias -walk \"-forward -1; -moveleft -1\";";
                break;
            case 6:
                moving_bind.name = "Walk forward + right.";
                moving_bind.description = "Start walking diagonally forwards + right while uncrouched.";
                moving_bind.code = "alias +walk \"+forward; +moveright\";\nalias -walk \"-forward -1; -moveright -1\";";
                break;
            case 7:
                moving_bind.name = "Walk back + left.";
                moving_bind.description = "Start walking diagonally backwards + left while uncrouched.";
                moving_bind.code = "alias +walk \"+back; +moveleft\";\nalias -walk \"-back -1; -moveleft -1\";";
                break;
            case 8:
                moving_bind.name = "Walk back + right.";
                moving_bind.description = "Start walking diagonally backwards + right while uncrouched.";
                moving_bind.code = "alias +walk \"+back; +moveright\";\nalias -walk \"-back -1; -moveright -1\";";
                break;
            case 9:
                moving_bind.name = "Walk forward with +moveup.";
                moving_bind.description = "Start walking forwards while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward\";\nalias -walk \"-moveup -1; -forward -1\";";
                break;
            case 10:
                moving_bind.name = "Walk back with +moveup.";
                moving_bind.description = "Start walking backwards while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +back\";\nalias -walk \"-moveup -1; -back -1\";";
                break;
            case 11:
                moving_bind.name = "Walk left with +moveup.";
                moving_bind.description = "Start walking left while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveleft\";\nalias -walk \"-moveup -1; -moveleft -1\";";
                break;
            case 12:
                moving_bind.name = "Walk right with +moveup.";
                moving_bind.description = "Start walking right while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveright\";\nalias -walk \"-moveup -1; -moveright -1\";";
                break;
            case 13:
                moving_bind.name = "Walk forward + left with +moveup.";
                moving_bind.description = "Start walking diagonally forwards + left while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveleft\";\nalias -walk \"-moveup -1; -forward -1; -moveleft -1\";";
                break;
            case 14:
                moving_bind.name = "Walk forward + right with +moveup.";
                moving_bind.description = "Start walking diagonally forwards + right while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveright\";\nalias -walk \"-moveup -1; -forward -1; -moveright -1\";";
                break;
            case 15:
                moving_bind.name = "Walk back + left with +moveup.";
                moving_bind.description = "Start walking diagonally backwards + left while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveleft\";\nalias -walk \"-moveup -1; -back -1; -moveleft -1\";";
                break;
            case 16:
                moving_bind.name = "Walk back + right with +moveup.";
                moving_bind.description = "Start walking diagonally backwards + right while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveright\";\nalias -walk \"-moveup -1; -back -1; -moveright -1\";";
                break;
            case 17:
                moving_bind.name = "Walk forward + leftx2.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +forward +moveleft +strafe +left while uncrouched.";
                moving_bind.code = "alias +walk \"+forward; +moveleft; +strafe; +left\";\nalias -walk \"-forward -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 18:
                moving_bind.name = "Walk forward + rightx2.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +forward +moveright +strafe +right while uncrouched.";
                moving_bind.code = "alias +walk \"+forward; +moveright; +strafe; +right\";\nalias -walk \"-forward -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 19:
                moving_bind.name = "Walk back + leftx2.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +back +moveleft +strafe +left while uncrouched.";
                moving_bind.code = "alias +walk \"+back; +moveleft; +strafe; +left\";\nalias -walk \"-back -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 20:
                moving_bind.name = "Walk back + rightx2.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +back +moveright +strafe +right while uncrouched.";
                moving_bind.code = "alias +walk \"+back; +moveright; +strafe; +right\";\nalias -walk \"-back -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 21:
                moving_bind.name = "Walk forward + leftx2 with +moveup.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +forward +moveleft +strafe +left while uncrouched with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveleft; +strafe; +left\";\nalias -walk \"-moveup -1; -forward -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 22:
                moving_bind.name = "Walk forward + rightx2 with +moveup.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +forward +moveright +strafe +right while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveright; +strafe; +right\";\nalias -walk \"-moveup -1; -forward -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 23:
                moving_bind.name = "Walk back + leftx2 with +moveup.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +back +moveleft +strafe +left while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveleft; +strafe; +left\";\nalias -walk \"-moveup -1; -back -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 24:
                moving_bind.name = "Walk back + rightx2 with +moveup.";
                moving_bind.description = "Start walking diagonally at 22.5 deg with +back +moveright +strafe +right while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveright; +strafe; +right\";\nalias -walk \"-moveup -1; -back -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 25:
                moving_bind.name = "Walk leftx2 with +moveup.";
                moving_bind.description = "Start walking to the left with +moveleft +strafe +left while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveleft; +strafe; +left\";\nalias -walk \"-moveup -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 26:
                moving_bind.name = "Walk rightx2 with +moveup.";
                moving_bind.description = "Start walking to the right with +moveright; +strafe +right while uncrouched and with +moveup (to walk slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveright; +strafe; +right\";\nalias -walk \"-moveup -1; -moveright -1; -strafe -1; -right -1\";";
                break;
    }

    } else {
        // Crouched starts
        switch (setup.start_moving) {
            case 0:
                moving_bind.name = "Stationary crouched.";
                moving_bind.description = "Start crouched, not moving.";
                moving_bind.code = "alias +walk \"\";\nalias -walk \"\";";
                break;
            case 1:
                moving_bind.name = "Crouch-walk forward.";
                moving_bind.description = "Start crouch-walking forwards.";
                moving_bind.code = "alias +walk \"+forward\";\nalias -walk \"-forward -1\";";
                break;
            case 2:
                moving_bind.name = "Crouch-walk back.";
                moving_bind.description = "Start crouch-walking backwards.";
                moving_bind.code = "alias +walk \"+back\";\nalias -walk \"-back -1\";";
                break;
            case 3:
                moving_bind.name = "Crouch-walk left.";
                moving_bind.description = "Start crouch-walking left.";
                moving_bind.code = "alias +walk \"+moveleft\";\nalias -walk \"-moveleft -1\";"
                break;
            case 4:
                moving_bind.name = "Crouch-walk right.";
                moving_bind.description = "Start crouch-walking right.";
                moving_bind.code = "alias +walk \"+moveright\";\nalias -walk \"-moveright -1\";";
                break;
            case 5:
                moving_bind.name = "Crouch-walk forward + left.";
                moving_bind.description = "Start crouch-walking diagonally forwards + left.";
                moving_bind.code = "alias +walk \"+forward; +moveleft\";\nalias -walk \"-forward -1; -moveleft -1\";";
                break;
            case 6:
                moving_bind.name = "Crouch-walk forward + right.";
                moving_bind.description = "Start crouch-walking diagonally forwards + right.";
                moving_bind.code = "alias +walk \"+forward; +moveright\";\nalias -walk \"-forward -1; -moveright -1\";";
                break;
            case 7:
                moving_bind.name = "Crouch-walk back + left.";
                moving_bind.description = "Start crouch-walking diagonally backwards + left.";
                moving_bind.code = "alias +walk \"+back; +moveleft\";\nalias -walk \"-back -1; -moveleft -1\";";
                break;
            case 8:
                moving_bind.name = "Crouch-walk back + right.";
                moving_bind.description = "Start crouch-walking diagonally backwards + right.";
                moving_bind.code = "alias +walk \"+back; +moveright\";\nalias -walk \"-back -1; -moveright -1\";";
                break;
            case 9:
                moving_bind.name = "Crouch-walk forward with +moveup.";
                moving_bind.description = "Start crouch-walking forwards with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward\";\nalias -walk \"-moveup -1; -forward -1\";";
                break;
            case 10:
                moving_bind.name = "Crouch-walk back with +moveup.";
                moving_bind.description = "Start crouch-walking backwards with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +back\";\nalias -walk \"-moveup -1; -back -1\";";
                break;
            case 11:
                moving_bind.name = "Crouch-walk left with +moveup.";
                moving_bind.description = "Start crouch-walking left with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveleft\";\nalias -walk \"-moveup -1; -moveleft -1\";";
                break;
            case 12:
                moving_bind.name = "Crouch-walk right with +moveup.";
                moving_bind.description = "Start crouch-walking right with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveright\";\nalias -walk \"-moveup -1; -moveright -1\";";
                break;
            case 13:
                moving_bind.name = "Crouch-walk forward + left with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally forwards + left with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveleft\";\nalias -walk \"-moveup -1; -forward -1; -moveleft -1\";";
                break;
            case 14:
                moving_bind.name = "Crouch-walk forward + right with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally forwards + right with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveright\";\nalias -walk \"-moveup -1; -forward -1; -moveright -1\";";
                break;
            case 15:
                moving_bind.name = "Crouch-walk back + left with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally backwards + left with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveleft\";\nalias -walk \"-moveup -1; -back -1; -moveleft -1\";";
                break;
            case 16:
                moving_bind.name = "Crouch-walk back + right with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally backwards + right with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveright\";\nalias -walk \"-moveup -1; -back -1; -moveright -1\";";
                break;
            case 17:
                moving_bind.name = "Crouch-walk forward + leftx2.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 deg with +forward +moveleft +strafe +left.";
                moving_bind.code = "alias +walk \"+forward; +moveleft; +strafe; +left\";\nalias -walk \"-forward -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 18:
                moving_bind.name = "Crouch-walk forward + rightx2.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 with +forward +moveright +strafe +right.";
                moving_bind.code = "alias +walk \"+forward; +moveright; +strafe; +right\";\nalias -walk \"-forward -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 19:
                moving_bind.name = "Crouch-walk back + leftx2.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 with +back +moveleft +strafe +left.";
                moving_bind.code = "alias +walk \"+back; +moveleft; +strafe; +left\";\nalias -walk \"-back -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 20:
                moving_bind.name = "Crouch-walk back + rightx2.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 with +back +moveright +strafe +right.";
                moving_bind.code = "alias +walk \"+back; +moveright; +strafe; +right\";\nalias -walk \"-back -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 21:
                moving_bind.name = "Crouch-walk forward + leftx2 with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 deg with +forward +moveleft +strafe +left with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveleft; +strafe; +left\";\nalias -walk \"-moveup -1; -forward -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 22:
                moving_bind.name = "Crouch-walk forward + rightx2 with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 deg with +forward +moveright +strafe +right with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +forward; +moveright; +strafe; +right\";\nalias -walk \"-moveup -1; -forward -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 23:
                moving_bind.name = "Crouch-walk back + leftx2 with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 deg with +back +moveleft +strafe +left with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveleft; +strafe; +left\";\nalias -walk \"-moveup -1; -back -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 24:
                moving_bind.name = "Crouch-walk back + rightx2 with +moveup.";
                moving_bind.description = "Start crouch-walking diagonally at 22.5 deg with +back +moveright +strafe +right with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +back; +moveright; +strafe; +right\";\nalias -walk \"-moveup -1; -back -1; -moveright -1; -strafe -1; -right -1\";";
                break;
            case 25:
                moving_bind.name = "Crouch-walk leftx2 with +moveup.";
                moving_bind.description = "Start crouch-walking to the left with +moveleft +strafe +left with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveleft; +strafe; +left\";\nalias -walk \"-moveup -1; -moveleft -1; -strafe -1; -left -1\";";
                break;
            case 26:
                moving_bind.name = "Crouch-walk rightx2 with +moveup.";
                moving_bind.description = "Start crouch-walking to the right with +moveright +strafe +right with +moveup (to move slower).";
                moving_bind.code = "alias +walk \"+moveup; +moveright; +strafe; +right\";\nalias -walk \"-moveup -1; -moveright -1; -strafe -1; -right -1\";";
                break;
        }
    }


    action_bind = {};

    const oldm1 = `old m1 to shoot ${setup.num_rockets > 1 ? `a total of ${setup.num_rockets} rockets` : "1 rocket"}`;
    const oldm1more = `old m1 to shoot ${setup.num_rockets - 1} additional ${setup.num_rockets - 1 > 1 ? "rockets" : "rocket"}`;

    switch (setup.start_action) {
        case 0:
            if (setup.num_rockets == 1) {
                action_bind.name = "Shoot 1 rocket.";
                action_bind.description = "Shoot 1 rocket (while looking straight down).";
            } else {
                action_bind.name = `H${oldm1}.`;
                action_bind.description = `H${oldm1} (while looking straight down).`;
            }
            action_bind.code = "alias +strike \"+attack\";\nalias -strike \"-attack -1\";";
            break;
        case 1:
            // Crouched setup
            if (setup.num_rockets == 1) {
                action_bind.name = "Shoot 1 rocket.";
                action_bind.description = "Shoot 1 rocket (while looking straight down).";
            } else {
                action_bind.name = `H${oldm1}.`;
                action_bind.description = `H${oldm1} (while looking straight down).`;
            }
            action_bind.code = "alias +strike \"+attack\";\nalias -strike \"-attack -1\";";
            break;
        case 2:
            if (setup.num_rockets == 0) {
                action_bind.name = "Jump.";
                action_bind.description = "Normal jump.";
            } else if (setup.num_rockets == 1) {
                action_bind.name = "JS.";
                action_bind.description = "JS (Jump shot). Shoot 1 rocket + jump at same time (while looking straight down).";
            } else {
                action_bind.name = `JS, then h${oldm1more}.`;
                action_bind.description = `JS (Jump shot). Shoot 1 rocket + jump at the same time (while looking straight down), then h${oldm1more}.`;
            }
            action_bind.code = "alias +strike \"+attack; +jump; -jump -1\";\nalias -strike \"-attack -1\";";
            break;
        case 3:
            if (setup.num_rockets == 0) {
                action_bind.name = "Crouched jump.";
                action_bind.description = "Crouch before jump (makes you go slightly higher than a normal jump).";
            } else if (setup.num_rockets == 1) {
                action_bind.name = "JDS.";
                action_bind.description = "JDS (Jump duck shot). Shoot 1 rocket + jump + duck at same time (while looking straight down).";
            } else {
                action_bind.name = `JDS, then h${oldm1more}.`;
                action_bind.description = `JDS (Jump duck shot). Shoot 1 rocket + jump + duck at the same time (while looking straight down), then h${oldm1more}.`;
            }
            action_bind.code = "alias +strike \"+attack; +jump; -jump -1; +duck\";\nalias -strike \"-attack -1; -duck -1\";";
            break;
        case 4:
            if (setup.num_rockets == 0) {
                action_bind.name = "Ctap jump.";
                action_bind.description = "A Ctap jump (makes you go slightly lower than a normal jump).";
            } else if (setup.num_rockets == 1) {
                action_bind.name = "Ctap JDS.";
                action_bind.description = "Ctap JDS (Ctap Jump duck shot). Shoot 1 rocket + Ctap at same time (while looking straight down).";
            } else {
                action_bind.name = `Ctap JDS, then h${oldm1more}.`;
                action_bind.description = `Ctap JDS (Ctap Jump duck shot). Shoot 1 rocket + Ctap at the same time (while looking straight down), then h${oldm1more}.`;
            }
            action_bind.code = "alias +strike \"+attack; +jump; -jump -1; +duck; -duck -1\";\nalias -strike \"-attack -1\";";
            break;
        case 5:
            //first_rocket_fired_at_tick += 34
            if (setup.num_rockets == 0) {
                action_bind.name = "Jump + quick-switch.";
                action_bind.description = "A normal jump combined with a quick-switch to rocket launcher (delays firing by 34 ticks).";
            } else {
                action_bind.name = `Jump + quick-switch, then h${oldm1}.`;
                action_bind.description = `A normal jump combined with a quick-switch to rocket launcher (delays firing by 34 ticks). Jump + quick-switch at same time (while looking straight down), then h${oldm1}.`;
            } 
            action_bind.code = "alias +strike \"slot1; +attack; +jump; -jump -1\";\nalias -strike \"-attack -1\";";
            break;
        case 6:
            //first_rocket_fired_at_tick += 34
            if (setup.num_rockets == 0) {
                action_bind.name = "Crouched jump + quick-switch.";
                action_bind.description = "Crouched jump combined with a quick-switch to rocket launcher (delays firing by 34 ticks).";
            } else {
                action_bind.name = `Crouched jump + quick-switch, then h${oldm1}.`;
                action_bind.description = `Crouched jump combined with a quick-switch to rocket launcher (delays firing by 34 ticks). Crouched jump + quick-switch at same time (while looking straight down), then h${oldm1}.`;
            } 
            action_bind.code = "alias +strike \"slot1; +attack; +jump; -jump -1; +duck\";\nalias -strike \"-attack -1; -duck -1\";";
            break;
        case 7:
            //first_rocket_fired_at_tick += 34
            if (setup.num_rockets == 0) {
                action_bind.name = "Ctap + quick-switch.";
                action_bind.description = "Ctap combined with a quick-switch to rocket launcher (delays firing by 34 ticks).";
            } else {
                action_bind.name = `Ctap + quick-switch, then h${oldm1}.`;
                action_bind.description = `Ctap combined with a quick-switch to rocket launcher (delays firing by 34 ticks). Ctap + quick-switch at same time (while looking straight down), then h${oldm1}.`;
            } 
            action_bind.code = "alias +strike \"slot1; +attack; +jump; -jump -1; +duck; -duck -1\";\nalias -strike \"-attack -1\";";
            break;
        case 8:
            //first_rocket_fired_at_tick -= 1
            if (setup.num_rockets == 1) {
                action_bind.name = "Ctap JDS (but press m1 1-tick early).";
                action_bind.description = "Ctap JDS (Ctap jump duck shot) with a 1-tick early rocket. This is requires manually timing the shot, but gives more height than a normal Ctap JDS.";
            } else {
                action_bind.name = `Ctap JDS (but press m1 1-tick early), then h${oldm1more}.`;
                action_bind.description = `Ctap JDS (Ctap jump duck shot) with a 1-tick early rocket, then h${oldm1more}. This is requires manually timing the shot, but gives more height than a normal Ctap JDS.`;
            }
            action_bind.code = "alias +strike \"+attack; +jump; -jump -1; +duck; -duck -1\";\nalias -strike \"-attack -1\";";
            break;
        case 9:
            //first_rocket_fired_at_tick -= 2
            if (setup.num_rockets == 1) {
                action_bind.name = "Ctap JDS (but press m1 2-tick early).";
                action_bind.description = "Ctap JDS (Ctap jump duck shot) with a 2-tick early rocket. This is requires manually timing the shot, but gives more height than a normal Ctap JDS. Useful on jumps such as jump_diabahra last.";
            } else {
                action_bind.name = `Ctap JDS (but press m1 2-tick early), then h${oldm1more}.`;
                action_bind.description = `Ctap JDS (Ctap jump duck shot) with a 2-tick early rocket, then h${oldm1more}. This is requires manually timing the shot, but gives more height than a normal Ctap JDS. Useful on jumps such as jump_diabahra last.`;
            }
            action_bind.code = "alias +strike \"+attack; +jump; -jump -1; +duck; -duck -1\";\nalias -strike \"-attack -1\";";
            break;
    }

    setup.binds = [moving_bind, action_bind];
    
    return setup;

}

/** Terminal-velocity remap used by Fancy BCheck search. */
export function normalizeLisHeight(inputVal) {
  const n = Math.floor(Number(inputVal));
  if (!Number.isFinite(n) || n < 0) return null;
  if (n > 8000) return 7000 - ((8000 - n) % 105);
  return n;
}

function folderForHeight(height) {
  const band = Math.floor(height / 100);
  // Fancy BCheck folders: 000to099, 100to199, …, 1000to1099
  const startBand = String(band * 100).padStart(3, "0");
  const endBand = String(band * 100 + 99).padStart(3, "0");
  return `${startBand}to${endBand}`;
}

function parseLisBuffer(buffer) {
  if (!buffer || buffer.byteLength % RECORD_SIZE !== 0) {
    console.error("[lis-db] Corrupt Fancy BCheck shard");
    return [];
  }
  const view = new DataView(buffer);
  const setups = [];
  for (let offset = 0; offset < buffer.byteLength; offset += RECORD_SIZE) {
    setups.push(decodeSetup(view, offset));
  }
  return setups;
}

export async function loadLisHeight(height) {
  const h = normalizeLisHeight(height);
  if (h == null) return [];
  if (heightCache.has(h)) return heightCache.get(h);

  const url = `${LIS_CDN}/data/${folderForHeight(h)}/${h}.bin.gz`;
  let setups = [];
  try {
    const response = await fetch(url);
    if (!response.ok) {
      heightCache.set(h, []);
      return [];
    }
    let buffer;
    if (response.body && typeof DecompressionStream !== "undefined") {
      const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
      buffer = await new Response(stream).arrayBuffer();
    } else {
      buffer = await response.arrayBuffer();
    }
    setups = parseLisBuffer(buffer);
  } catch (err) {
    console.warn("[lis-db] Failed to load height", h, err);
    setups = [];
  }
  heightCache.set(h, setups);
  return setups;
}

export function clearLisCache() {
  heightCache.clear();
}

/** Fancy BCheck only defines +walk / +strike — add key binds so paste-in-CFG works. */
export function formatLisCfg(raw, { walkKey = "mouse4", strikeKey = "mouse5" } = {}) {
  const parts = (raw?.binds || []).map((b) => b?.code).filter(Boolean);
  const lines = [
    "// Fancy BCheck LIS — hold +walk, then TAP +strike (do not hold strike).",
    "// Look straight down. Match /speedo to the hspeed row. Crouch colors matter.",
    ...parts.flatMap((block) => String(block).split(/\r?\n/)).filter(Boolean),
    `bind ${walkKey} +walk`,
    `bind ${strikeKey} +strike`,
  ];
  return lines.join("\n");
}

export function lisSpeedRows(raw) {
  const speeds = Array.isArray(raw?.rocketSpeeds) ? raw.rocketSpeeds : [];
  const fired = Number(raw?.rocket_fired_crouched_flag) || 0;
  const hit = Number(raw?.rocket_hit_crouched_flag) || 0;
  return speeds.map((speed, index) => {
    const firedCrouched = (fired & (1 << index)) !== 0;
    const hitCrouched = (hit & (1 << index)) !== 0;
    let label;
    let crouch = "stand";
    if (index === 0) {
      label = speed.toFixed(2);
      crouch = firedCrouched ? "duck" : "stand";
    } else if (speed === 0) {
      label = `R${index}: —`;
      crouch = firedCrouched ? "duck" : "stand";
    } else if (firedCrouched && hitCrouched) {
      label = `R${index}: ${speed.toFixed(2)}`;
      crouch = "duck";
    } else if (!firedCrouched && !hitCrouched) {
      label = `R${index}: ${speed.toFixed(2)}`;
      crouch = "stand";
    } else if (firedCrouched && !hitCrouched) {
      label = `R${index}: ${speed.toFixed(2)} (C→S)`;
      crouch = "mixed";
    } else {
      label = `R${index}: ${speed.toFixed(2)} (Ctap)`;
      crouch = "mixed";
    }
    return { index, speed, label, crouch, firedCrouched, hitCrouched };
  });
}

export function lisToHubSetup(raw, height) {
  const tech = raw.techniques || {};
  const launcher =
    raw.launcher === "any launcher" ? "any" : String(raw.launcher || "stock").toLowerCase();
  let type = "bounce";
  if (tech.jumpbug?.possible) type = "jb";
  else if (tech.bhop?.possible || tech.standingBounce?.possible) type = "bhop";

  const action = raw.binds?.[1];
  const move = raw.binds?.[0];
  const launcherLabel = launcher === "any" ? "Any" : launcher[0].toUpperCase() + launcher.slice(1);
  const actionLabel = (action?.name || "Setup").replace(/\.$/, "");
  const speeds = Array.isArray(raw.rocketSpeeds) ? raw.rocketSpeeds : [];
  const leaveSpeed = speeds.length ? speeds[speeds.length - 1] : 0;
  let speed = "medium";
  if (leaveSpeed >= 400) speed = "high";
  else if (leaveSpeed <= 200) speed = "low";

  const auto = !!(
    tech.bounce?.automatic ||
    tech.bounce?.fullyAutomatic ||
    tech.standingBounce?.automatic ||
    raw.ABOUNCE ||
    raw.FABOUNCE
  );
  const sync = !!(
    tech.syncedBounce?.possible ||
    tech.syncedStandingBounce?.possible ||
    raw.SBOUNCE
  );
  const ctap = !!(raw.CTAP_JDS || raw.ONETICK || raw.TWOTICK);
  const cfg = formatLisCfg(raw);
  const steps = [
    "Hold +walk (mouse4) for the whole setup.",
    "Look straight down — do not move the mouse.",
    `TAP +strike (mouse5): ${action?.name || "action"}. Release strike; hold M1 only if you need extra rockets.`,
    move?.description,
    action?.description,
  ].filter(Boolean);

  return {
    id: `lis-${height}-${String(raw.id)}`,
    name: `${launcherLabel} · ${actionLabel}`,
    weapon: launcher,
    type,
    height: Number(height),
    distance: Math.round(leaveSpeed) || 0,
    sync,
    ctap,
    wall: false,
    simple: !!raw.SIMPLE,
    auto,
    rockets: Number(raw.rocketCount) || 0,
    speed,
    difficulty: raw.SIMPLE ? 2 : raw.ONETICK || raw.TWOTICK ? 5 : 3,
    notes: [
      `Fancy BCheck LIS #${String(raw.id)} (simulation).`,
      move?.name,
      action?.name,
    ]
      .filter(Boolean)
      .join(" · "),
    steps,
    binds: [cfg],
    bindCards: (raw.binds || []).filter((b) => b?.name),
    speedRows: lisSpeedRows(raw),
    source: "lis",
    lis: raw,
  };
}

/** Map Jump HUB yes/neu/no prefs onto Fancy BCheck per-setup flag bytes. */
const PREF_TO_FLAG = {
  stock: "STOCK",
  original: "ORIG",
  mangler: "MANG",
  typeBounce: "BOUNCE",
  typeBhop: "BHOP",
  typeJb: "JB",
  sync: "SBOUNCE",
  ctap: "CTAP_JDS",
  simple: "SIMPLE",
  auto: "ABOUNCE",
  highSpeed: "SPEED",
  compact: "COMPACT",
  lowDiff: "CONIST",
};

export function scoreLisSetup(hubSetup, prefSignFn, prefWeightFn) {
  if (!hubSetup) return 0;
  const raw = hubSetup.lis || {};
  let score = 0;
  for (const [prefKey, flag] of Object.entries(PREF_TO_FLAG)) {
    const sign = prefSignFn(prefKey);
    if (!sign) continue;
    const v = Number(raw[flag]) || 0;
    score += v * sign * (prefWeightFn(prefKey) / 20);
  }
  if (raw.ONETICK) score -= 40;
  if (raw.TWOTICK) score -= 50;
  if (raw.FABOUNCE && prefSignFn("auto") > 0) score += prefWeightFn("auto") * 0.5;
  return Math.round(score * 10) / 10;
}

export { LIS_CDN, FLAG_NAMES, RECORD_SIZE };
