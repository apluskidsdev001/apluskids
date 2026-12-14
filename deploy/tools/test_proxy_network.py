"""Test the exact proxy patch against the original and profiles-only releases."""
from __future__ import annotations
import argparse
import copy
import hashlib
import json
from pathlib import Path
import tarfile
from unittest.mock import patch as mock_patch
import yaml
from fix_proxy_network import patch, restart_and_check
from prepare_release import private_directory, write_json


def validate(work, archives):
    private_directory(work)
    cases=[]
    for number, archive_path in enumerate(archives):
        root=work/f"case-{number}"
        (root/"deploy").mkdir(parents=True)
        with tarfile.open(archive_path) as archive:
            names=archive.getnames()
            config_name=next(n for n in names if n.endswith('/deploy/compose.yml'))
            manifest_name=next(n for n in names if n.endswith('/release.sha256'))
            original=archive.extractfile(config_name).read()
            original_manifest=archive.extractfile(manifest_name).read()
        (root/'deploy/compose.yml').write_bytes(original)
        (root/'release.sha256').write_bytes(original_manifest)
        before=yaml.safe_load(original)
        expected=copy.deepcopy(before)
        expected['services']['nginx']['networks']=['internal','outbound']
        changed=patch(root)
        assert changed == (before['services']['nginx']['networks'] != ['internal','outbound'])
        updated=(root/'deploy/compose.yml').read_bytes()
        assert yaml.safe_load(updated)==expected
        if changed:
            assert (root/'deploy/compose.yml.before-proxy-network').read_bytes()==original
            assert (root/'release.sha256.before-proxy-network').read_bytes()==original_manifest
        assert not patch(root)
        assert (root/'deploy/compose.yml').read_bytes()==updated
        old_lines=original_manifest.decode('utf-8').splitlines()
        new_lines=(root/'release.sha256').read_text(encoding='utf-8').splitlines()
        old_other=[s for s in old_lines if not s.endswith('  deploy/compose.yml')]
        new_other=[s for s in new_lines if not s.endswith('  deploy/compose.yml')]
        assert old_other==new_other
        assert hashlib.sha256(updated).hexdigest()+'  deploy/compose.yml' in new_lines
        assert expected['services']['db']['networks']==['internal']
        assert not expected['services']['db'].get('ports') and not expected['services']['api'].get('ports')
        assert expected['services']['nginx']['ports']==['127.0.0.1:8080:8080']
        # A changed file must not get silently re-signed or modified.
        tampered=updated+b'\n# unexpected change\n'
        (root/'deploy/compose.yml').write_bytes(tampered)
        try:
            patch(root)
        except ValueError:
            pass
        else:
            raise AssertionError('Unexpected configuration was accepted')
        assert (root/'deploy/compose.yml').read_bytes()==tampered
        assert (root/'release.sha256').read_text(encoding='utf-8').splitlines()==new_lines
        cases.append({'archive':archive_path.name,'only_nginx_network_changed':True,'idempotent':True,'other_checksum_entries_preserved':True,'unknown_changes_refused':True})

    root=work/'workflow'
    settings=root/'external/settings.env'
    settings.parent.mkdir(parents=True)
    policy=settings.parent/'profile-only-data-converted'
    policy.write_text('/private/backup\n',encoding='utf-8')
    with mock_patch('fix_proxy_network.subprocess.run') as run:
        restart_and_check(root,settings)
        calls=[call.args[0] for call in run.call_args_list]
        assert len(calls)==3
        assert calls[0][-5:]==['up','-d','--no-deps','--force-recreate','nginx']
        assert 'db' not in calls[0] and 'api' not in calls[0] and 'web' not in calls[0]
        assert calls[1][0]=='curl' and calls[2][0]=='bash'
    assert (settings.parent/'release-directory').read_text(encoding='utf-8').strip()==str(root)
    assert (settings.parent/'profiles-only-backup').read_bytes()==policy.read_bytes()
    result={'status':'passed','release_patch_cases':cases,'restart_scoped_to_nginx_only':True,'loopback_binding_preserved':True,'database_isolation_preserved':True}
    write_json(work/'result.json',result)
    print(json.dumps(result,indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work',type=Path,required=True)
    parser.add_argument('--archive',type=Path,action='append',required=True)
    args=parser.parse_args()
    validate(args.work.resolve(),[p.resolve() for p in args.archive])
