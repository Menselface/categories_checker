import json


class GPCExtractor:
    old_file_path = 'hm_before_delete.json'
    new_taxonomy_path = 'hm_com_fr_categories_test.json'
    before_delete_map = {}
    new_taxonomy_urls = []
    matches = {}
    not_found = {}

    case_part = ""
    urls = []
    final = None

    def gpc_extract(self, path):
        ...

    def __gpc_extract_before_delete(self):
        with open(self.old_file_path, 'r', encoding='utf-8') as f:
            before_delete = json.load(f)
        for line in before_delete:
            gpc = line.get('gpc_brick')
            if not gpc:
                continue
            url = line.get('url').strip()
            self.before_delete_map.update({url: gpc})


    def __extract_urls_from_new_taxonomy(self):
        with open(self.new_taxonomy_path, 'r', encoding='utf-8') as f:
            new_taxonomy = json.load(f)
            self.new_taxonomy_urls = [i.get('url') for i in new_taxonomy]

    def get_gpc_matches(self):
        self.__gpc_extract_before_delete()
        self.__extract_urls_from_new_taxonomy()
        for url in self.new_taxonomy_urls:
            if not self.before_delete_map.get(url):
                continue
            self.matches.update({url: self.before_delete_map.get(url)})
            self.case_part += f"WHEN url = '{url}' THEN '{self.before_delete_map.get(url)}'\n"
            self.urls.append(url)
        for url in self.before_delete_map.keys():
            if not self.matches.get(url):
                self.not_found.update({url: self.before_delete_map.get(url)})

    def create_update_sql(self):
        begin = "UPDATE table_name SET gpc_brick = CASE\n"
        urls_quoted = ",\n".join(f"'{url}'" for url in self.urls)
        final = f"END\nWHERE url IN (\n{urls_quoted}\n)"
        return f"{begin}{self.case_part}{final}"


    def get_result(self):
        self.get_gpc_matches()
        print(self.create_update_sql())
        print(self.not_found)


if __name__ == '__main__':

    path = 'hm_before_delete.json'
    gpc = GPCExtractor()
    gpc.get_result()

