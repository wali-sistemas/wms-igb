import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute, Params } from '@angular/router';
import { GLOBAL } from '../../services/global';
import { Observable } from 'rxjs/Observable';
import { PackingBox } from '../../models/packing-box';
import { PackingRecord } from '../../models/packing-record';
import { Printer } from '../../models/printer';
import { OrderDoc } from '../../models/order-doc';
import { UserService } from '../../services/user.service';
import { PackingService } from '../../services/packing.service';
import { InvoiceService } from '../../services/invoice.service';
import { PrintService } from '../../services/print.service';
import { GenericService } from '../../services/generic';
import { ReportService } from '../../services/report.service';
import { HealthchekService } from '../../services/healthchek.service';
import { CubicService } from '../../services/cubic.service';
import { MotorepuestoService } from '../../services/motorepuesto.service';
import 'rxjs/Rx'
import 'rxjs/add/observable/forkJoin';

declare var $: any;

/** Componente (itemCode) dentro de un producto padre */
export interface PackingChild {
  itemCode: string;
  picked: number;
  packed: boolean;
  boxNumber: any;
  binCode: string;
  row: Array<any>;
}

/** Producto padre (itemCodeFather) con su lista de materiales */
export interface PackingGroup {
  itemCodeFather: string;
  isKit: boolean;
  binCode: string;
  location: string;
  children: Array<PackingChild>;
  totalPicked: number;
  packedCount: number;
  allPacked: boolean;
  boxes: string;
}

@Component({
  templateUrl: './packing.component.html',
  styleUrls: ['./packing.component.css'],
  providers: [UserService, PackingService, InvoiceService, PrintService, GenericService, ReportService, HealthchekService, CubicService, MotorepuestoService]
})
export class PackingComponent implements OnInit {
  public urlShared: string = GLOBAL.urlShared;
  public processDeliveryStatus: string = 'none';
  public processClosePackingOrderStatus: string = 'none';
  public processPrintLabelsStatus: string = 'none';
  public processInvoiceStatus: string = 'none';
  public processOrderLinkStatus: string = 'none';
  public selectedPrinter: string = '';
  public deliveryErrorMessage: string = '';
  public itemCodeErrorMessage: string = '';
  public quantityErrorMessage: string = '';
  public binErrorMessage: string = '';
  public binCode: string = '';
  public itemCode: string = '';
  public itemCodeFather: string = '';
  public itemName: string = '';
  public dscripction: string = '';
  public selectedCustomer: string = '';
  public selectedOrderByInvoice: string = '';
  public errorMessage: string = '';
  public errorMessageModal: string = '';
  public warnMessageOrdersByInvoice: string = '';
  public exitMessage: string = '';
  public selectedOrder: number = 0;
  public qtyBox: number = 0;
  public boxTotal: number = 0;
  public expectedItemQuantity: number = 0;
  public itemQuantity: number | null = null;
  public orderNumber: number = 0;
  public idPackingList: number = 0;
  public idPackingOrder: number = 0;
  public picked: number = 0;
  public docEntryDelivery: number = 0;
  public docEntryInvoice: number = 0;
  public idCubic: number = 0;
  public isVisibleItemCode: boolean = false;
  public addNewBoxEnabled: boolean = false;
  public customersListDisabled: boolean = false;
  public packingOrdersComplete: boolean = false;
  public autoBox: boolean = false;
  public disabledAutoBox: boolean = false;
  public ordersList: Array<any> = [];
  public customersList: Array<any> = [];
  public specialPacking: Array<any> = [];
  public ordersByInvoice: Array<any> = [];
  public usedBoxesList: Array<PackingBox> = [];
  public boxes: Array<PackingBox> = [];
  public printersList: Array<Printer> = [];
  public selectedBox: PackingBox = new PackingBox();
  public selectedBoxItems: Map<string, number> = this.selectedBox.items;
  public selectedSalesPerson: string = '';
  public salesPersonList: Array<any> = [];
  public identity: any;
  //Variables creadas para la session de impresión
  public schema: string = '';
  public currentUser: string = '';
  public histLoaded = false;
  public prevSessions: any[] = [];
  public prevSessionsCount = 0;
  public prevTotalBoxes = 0;
  public prevLastAt = '';
  public prevLastUser = '';
  public prevLastPrinter = '';
  public lastHistoryForOrder: number = 0;
  //Variables creadas para la impresión de facturas
  public orderLookupNumber: string = '';
  public orderDocResult: OrderDoc = new OrderDoc();
  public orderDocError: string = '';
  public orderDocLoading: boolean = false;
  //Lista de ítems de la orden + lista agrupada por itemCodeFather
  private _orderItemsList: Array<any> = [];
  public groupedItems: Array<PackingGroup> = [];
  //Empaque por producto padre (todos los componentes a la vez)
  public kitFather: string = '';
  public kitLines: Array<{ child: PackingChild, quantity: number }> = [];
  public kitSaving: boolean = false;

  constructor(private _userService: UserService, private _packingService: PackingService, private _invoiceService: InvoiceService, private _printService: PrintService, private _router: Router, private _generic: GenericService, private _reportService: ReportService, private _healthchekService: HealthchekService, private _cubicService: CubicService, private _motorepuestoService: MotorepuestoService) {
    this.start();
  }

  get orderItemsList(): Array<any> {
    return this._orderItemsList;
  }

  set orderItemsList(value: Array<any>) {
    this._orderItemsList = value || [];
    this.groupedItems = this.groupItems(this._orderItemsList);
  }

  private start() {
    this.customersList = new Array<any>();
    this.ordersList = new Array<any>();
    this.orderItemsList = new Array<any>();
    this.boxes = new Array<PackingBox>();
    this.selectedBox = new PackingBox();
    this.selectedBoxItems = this.selectedBox.items;
    this.selectedCustomer = '';
    this.selectedOrder = 0;
    this.specialPacking = new Array<any>();
    this.ordersByInvoice = new Array<any>();
    this.salesPersonList = new Array<any>();
    this.selectedSalesPerson = '';
  }

  ngOnInit() {
    this.identity = this._userService.getItentity();
    if (this.identity === null) {
      this._router.navigate(['/']);
      return;
    }

    //El schema se necesita antes de cargar ítems (agrupación por itemCodeFather)
    this.schema = this.identity.selectedCompany;
    this.currentUser = this.identity.username;

    $('#modal_quantity').on('shown.bs.modal', function () {
      $('#quantity').focus();
    });
    this.loadCustomers();
    this.listOpenJobs();
    this.isPackingComplete();
  }

  private redirectIfSessionInvalid(error: any) {
    if (error && error.status && error.status == 401) {
      localStorage.removeItem('igb.identity');
      localStorage.removeItem('igb.selectedCompany');
      this._router.navigate(['/']);
    }
  }

  /**
   * Agrupa las filas de la orden por itemCodeFather (row[3]).
   * En REDPLAS el componente viene en row[7]; en otros esquemas el ítem es row[3].
   * Índices de la fila: [0]=bin, [1]=ubicación, [2]=picked, [3]=padre, [5]=empacado, [6]=caja, [7]=componente
   */
  private groupItems(rows: Array<any>): Array<PackingGroup> {
    const map: { [key: string]: PackingGroup } = {};
    const result: Array<PackingGroup> = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const father = row[3];
      const childCode = (this.schema == 'REDPLAS' && row[7]) ? row[7] : row[3];

      let group = map[father];
      if (!group) {
        group = {
          itemCodeFather: father,
          isKit: false,
          binCode: row[0],
          location: row[1],
          children: [],
          totalPicked: 0,
          packedCount: 0,
          allPacked: false,
          boxes: ''
        };
        map[father] = group;
        result.push(group);
      }

      group.children.push({
        itemCode: childCode,
        picked: Number(row[2]) || 0,
        packed: Number(row[5]) > 0,
        boxNumber: row[6],
        binCode: row[0],
        row: row
      });
    }

    for (let j = 0; j < result.length; j++) {
      const g = result[j];
      g.isKit = g.children.length > 1 || g.children[0].itemCode !== g.itemCodeFather;
      g.totalPicked = g.children.reduce((sum: number, c: PackingChild) => sum + c.picked, 0);
      g.packedCount = g.children.filter((c: PackingChild) => c.packed).length;
      g.allPacked = g.packedCount === g.children.length;

      //Cajas donde quedaron los componentes (sin repetir), ej: "2" o "1, 2"
      const boxList: Array<any> = [];
      g.children.forEach((c: PackingChild) => {
        if (c.packed && boxList.indexOf(c.boxNumber) === -1) {
          boxList.push(c.boxNumber);
        }
      });
      g.boxes = boxList.join(', ');
    }

    return result;
  }

  public trackByFather(index: number, group: PackingGroup) {
    return group.itemCodeFather;
  }

  /**
   * Selecciona el producto padre: carga todos sus componentes pendientes
   * (picked > 0 y sin empacar) con la cantidad picked como valor por defecto.
   */
  public selectGroup(group: PackingGroup) {
    this.errorMessage = '';
    this.errorMessageModal = '';

    const pending = group.children.filter(c => !c.packed && c.picked > 0);
    if (pending.length === 0) {
      return;
    }

    this.kitFather = group.itemCodeFather;
    this.kitLines = pending.map(c => ({ child: c, quantity: c.picked }));
    this.qtyBox = 0;
    this.customersListDisabled = true;
    $('#cantidad_kit').modal('show');
  }

  public get kitTotalQuantity(): number {
    return this.kitLines.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);
  }

  public validateKitQuantity() {
    if (this.kitSaving) {
      return;
    }
    this.errorMessage = '';
    this.errorMessageModal = '';

    if (this.qtyBox == null || this.qtyBox < 0) {
      this.errorMessageModal = 'Debe seleccionar la caja de destino.';
      return;
    }

    const lines = this.kitLines.filter(l => Number(l.quantity) > 0);
    if (lines.length === 0) {
      this.errorMessageModal = 'Debe ingresar la cantidad de al menos un componente.';
      return;
    }

    for (let i = 0; i < this.kitLines.length; i++) {
      const l = this.kitLines[i];
      if (Number(l.quantity) < 0) {
        this.errorMessageModal = 'La cantidad de ' + l.child.itemCode + ' no puede ser negativa.';
        return;
      }
      if (Number(l.quantity) > l.child.picked) {
        this.errorMessageModal = 'La cantidad de ' + l.child.itemCode +
          ' es superior a la cantidad solicitada (' + l.child.picked + ').';
        return;
      }
    }

    //Caja destino: nueva (siguiente consecutivo) o existente
    let maxBox = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      maxBox = Math.max(maxBox, this.boxes[i].boxNumber);
    }
    const boxNumber = this.qtyBox == 0 ? maxBox + 1 : Number(this.qtyBox);

    const box = new PackingBox();
    box.boxDisplayName = 'Caja #' + boxNumber;
    box.boxNumber = boxNumber;
    for (let i = 0; i < lines.length; i++) {
      box.addItem(lines[i].child.itemCode, Number(lines[i].quantity));
    }
    this.boxes.push(box);

    //El modal del kit queda abierto (botón en "Empacando…") mientras se guardan los registros.
    //No se abre el modal de procesamiento aquí para evitar abrir/cerrar modales encima de otros.
    this.kitSaving = true;
    this.saveKitRecords(lines, boxNumber, 0);
  }

  /**
   * Cierra el modal del kit y, cuando terminó de cerrarse (backdrop incluido),
   * ejecuta la acción siguiente. Evita que la pantalla quede bloqueada.
   */
  private closeKitModal(afterClose: () => void) {
    this.kitSaving = false;
    const modal = $('#cantidad_kit');
    if (!modal.hasClass('in')) {
      afterClose();
      return;
    }
    modal.one('hidden.bs.modal', () => {
      this.kitLines = [];
      this.kitFather = '';
      afterClose();
    });
    modal.modal('hide');
  }

  /**
   * Red de seguridad: si no queda ningún modal visible, elimina backdrops huérfanos.
   */
  private cleanupModalBackdrop() {
    setTimeout(() => {
      if ($('.modal.in').length === 0) {
        $('.modal-backdrop').remove();
        $('body').removeClass('modal-open').css('padding-right', '');
      }
    }, 600);
  }

  /**
   * Crea los packing records uno tras otro (secuencial) para que todos
   * usen el idPackingList devuelto por el primer registro.
   */
  private saveKitRecords(lines: Array<{ child: PackingChild, quantity: number }>, boxNumber: number, index: number) {
    if (index >= lines.length) {
      this.closeKitModal(() => this.showAllItems());
      return;
    }

    const line = lines[index];
    const packingRecord = new PackingRecord();
    packingRecord.idPackingList = this.idPackingList;
    packingRecord.binCode = line.child.binCode;
    packingRecord.itemCode = line.child.itemCode;
    packingRecord.itemCodeFather = this.kitFather;
    packingRecord.itemName = this.itemName;
    packingRecord.quantity = Number(line.quantity);
    packingRecord.boxNumber = boxNumber;
    packingRecord.customerId = this.selectedCustomer;
    packingRecord.orderNumber = this.selectedOrder;
    packingRecord.employee = this.identity.username;
    packingRecord.idPackingOrder = this.idPackingOrder;

    this._packingService.createPackingRecord(packingRecord).subscribe(
      response => {
        if (response.code === 0) {
          this.idPackingList = response.content.idPackingList;
          this.saveKitRecords(lines, boxNumber, index + 1);
        } else {
          const message = 'Error empacando ' + line.child.itemCode + ': ' + response.content;
          this.closeKitModal(() => {
            if (response.code == -2) {
              $('#clean_confirmation').modal({ backdrop: 'static', keyboard: false, show: true });
              this.errorMessage = message;
            } else {
              this.showAllItems();
              //showAllItems limpia errorMessage al iniciar, por eso se asigna después
              this.errorMessage = message;
            }
          });
        }
      },
      error => {
        console.error('Ocurrio un error creando el packing record del kit.', error);
        const message = 'Lo sentimos. Se produjo un error empacando ' + line.child.itemCode + '.';
        this.closeKitModal(() => {
          this.showAllItems();
          this.errorMessage = message;
          this.redirectIfSessionInvalid(error);
        });
      }
    );
  }

  public onOrderBlur() {
    this.histLoaded = false;
    this.prevSessions = [];
    this.prevSessionsCount = 0;
    this.prevTotalBoxes = 0;
    this.prevLastAt = '';
    this.prevLastUser = '';
    this.prevLastPrinter = '';
    if (typeof this.lastHistoryForOrder !== 'undefined') {
      this.lastHistoryForOrder = 0;
    }

    if (this.orderNumber == null || this.orderNumber <= 0) {
      this.histLoaded = true;
      return;
    }

    this._invoiceService.getPrinterSessions(Number(this.orderNumber), this.identity.selectedCompany).subscribe(
      response => {
        if (response && response.code === 0) {
          const list = response.content || [];
          this.prevSessions = list;
          this.prevSessionsCount = list.length;

          if (list.length > 0) {
            let total = 0;
            for (let i = 0; i < list.length; i++) {
              total += Number(list[i].u_box_qty) || 0;
            }
            this.prevTotalBoxes = total;
            const last = list[0];
            this.prevLastAt = last.u_created_at ? new Date(last.u_created_at).toLocaleString() : '';
            this.prevLastUser = last.u_username ? last.u_username : 'N/D';
            this.prevLastPrinter = last.u_printer_name ? last.u_printer_name : 'N/D';

            if (typeof this.lastHistoryForOrder !== 'undefined') {
              this.lastHistoryForOrder = this.orderNumber;
            }
          }
        } else {
          console.warn('Historial de impresión no disponible:', response ? response.content : 'Respuesta vacía');
        }
        this.histLoaded = true;
      },
      error => {
        console.error('Ocurrió un error consultando historial de impresión.', error);
        this.histLoaded = true;
      }
    );
  }

  public confirmReprint() {
    $('#confirm_reprint').modal('hide');
    $('#modal_transfer_process').modal({ backdrop: 'static', keyboard: false, show: true });
    this._printAndLog();
  }

  public cancelReprint() {
    $('#confirm_reprint').modal('hide');
  }

  private _printAndLog() {
    const payload = {
      u_order_num: Number(this.orderNumber),
      u_box_qty: Number(this.qtyBox),
      u_printer_name: this.selectedPrinter,
      u_username: this.currentUser
    };

    const RePrintDTO = {
      orderNumber: this.orderNumber,
      boxNumber: this.qtyBox,
      printerName: this.selectedPrinter,
      assigBoxInvoice: this.autoBox
    };

    //Imprimir
    this._printService.reprintOrder(RePrintDTO).subscribe(
      response => {
        if (response.code == 0) {
          this._invoiceService.insertPrinterSession(this.identity.selectedCompany, payload).subscribe(
            response => {
              $('#modal_transfer_process').modal('hide');
              this.exitMessage = 'Reimprimiendo las etiquetas exitosamente.';
            },
            error => {
              console.error('Error registrando la sesión de impresión:', error);
              $('#modal_transfer_process').modal('hide');
              this.exitMessage = 'Impresión exitosa (no se pudo registrar el log).';
            }
          );
        } else {
          $('#modal_transfer_process').modal('hide');
          this.errorMessage = response.content || 'Error en la impresión.';
        }
      },
      error => {
        $('#modal_transfer_process').modal('hide');
        this.errorMessage = 'Lo sentimos. Se produjo un error interno.';
        console.error('Ocurrió un error re-imprimiendo las etiquetas de empaque.', error);
      }
    );
  }

  private listSalesPersonActive() {
    this._generic.listSalesPersonActive().subscribe(
      response => {
        this.salesPersonList = response;
      }, error => {
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  private listOpenJobs() {
    this._packingService.listOpenJobRecords(this.identity.username).subscribe(
      response => {
        if (response.content.length > 0) {
          this.customersListDisabled = true;
          const firstRecord = response.content[0];
          this.selectedOrder = Number(firstRecord[2]);
          this.selectedCustomer = firstRecord[3];
          this.idPackingList = Number(firstRecord[1]);
          //No se toma idPackingOrder del registro (la posición [6] puede traer el itemCode).
          //Se resuelve desde la lista de órdenes del cliente en loadCustomerOrders.
          this.idPackingOrder = 0;
          for (let i = 0; i < response.content.length; i++) {
            const record = response.content[i];
            if (this.boxes.length < record[12]) {
              //Si hay que agregar la caja
              const box = new PackingBox();
              box.boxDisplayName = 'Caja #' + record[12];
              box.boxNumber = record[12];
              box.addItem(record[7], record[9]);
              this.boxes.push(box);
            }
          }
          //Al cargar las órdenes se obtiene el idPackingOrder real y se muestran los ítems
          this.loadCustomerOrders(true);
        }
      },
      error => {
        console.error('Ocurrio un error procesando ítems para packing.', error);
      }
    );
  }

  private loadCustomers() {
    this._packingService.listCustomers().subscribe(
      response => {
        this.customersList = response.content;
      },
      error => {
        console.error("ocurrio un error listando los cliente. ", error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  /**
   * @param resumeOpenJob true cuando se retoma un packing abierto: después de cargar
   * las órdenes se resuelve el idPackingOrder de la orden seleccionada y se muestran sus ítems.
   */
  public loadCustomerOrders(resumeOpenJob: boolean = false) {
    this.errorMessage = '';
    this.exitMessage = '';
    this._packingService.listCustomerOrders(this.selectedCustomer).subscribe(
      response => {
        this.ordersList = response.content || [];
        if (resumeOpenJob) {
          this.setIdPackingOrder();
        }
      },
      error => {
        console.error('ocurrio un error al consultar las ordenes del cliente. ', error);
        this.redirectIfSessionInvalid(error);
      }
    );
    this.orderItemsList = new Array<any>();
  }

  public validateItemQuantity() {
    this.errorMessage = '';
    this.errorMessageModal = '';

    if (this.itemQuantity == null || this.itemQuantity <= 0 || this.qtyBox == null || this.qtyBox < 0) {
      this.errorMessageModal = 'Debe ingresar todos los campos obligatorios.'
      this.getScrollTop();
      return;
    }
    if (this.picked < this.itemQuantity) {
      this.errorMessageModal = 'La cantidad ingresada es superior a la cantidad solicitada (' + this.picked + ').';
      this.getScrollTop();
      return;
    } else {
      this.addBox();
      this.addItemToBox();
      $('#cantidad').modal('hide');
    }
  }

  public addBox() {
    const newBox: PackingBox = new PackingBox();

    let maxBox = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      maxBox = Math.max(maxBox, this.boxes[i].boxNumber);
    }
    //Nueva caja: generar el siguiente consecutivo
    const boxNumber = this.qtyBox == 0 ? maxBox + 1 : Number(this.qtyBox);

    newBox.boxDisplayName = 'Caja #' + boxNumber;
    newBox.boxNumber = boxNumber;
    newBox.addItem(this.itemCode, this.itemQuantity === null ? 0 : this.itemQuantity);

    this.boxes.push(newBox);
  }

  private getUsedBoxesList() {
    this.usedBoxesList = new Array<PackingBox>();

    this._packingService.getBoxPackingList(this.identity.username).subscribe(
      response => {
        for (let i = 0; i < response.content.length; i++) {
          const box = new PackingBox();
          box.boxNumber = response.content[i];
          box.boxDisplayName = 'Caja #' + response.content[i];
          this.usedBoxesList.push(box);
        }
      },
      error => {
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public confirmAddToBox(idx: number) {
    this.errorMessage = '';
    this.errorMessageModal = '';
    if (idx >= 0) {
      this.addNewBoxEnabled = true;
    } else {
      this.addNewBoxEnabled = false;
    }
  }

  public addItemToBox() {
    const packingRecord = new PackingRecord();
    packingRecord.idPackingList = this.idPackingList;
    packingRecord.binCode = this.binCode;
    packingRecord.itemCode = this.itemCode;
    packingRecord.itemCodeFather = this.itemCodeFather;
    packingRecord.itemName = this.itemName;
    packingRecord.quantity = this.itemQuantity === null ? 0 : this.itemQuantity;
    packingRecord.boxNumber = this.boxes[this.boxes.length - 1].boxNumber;
    packingRecord.customerId = this.selectedCustomer;
    packingRecord.orderNumber = this.selectedOrder;
    packingRecord.employee = this.identity.username;
    packingRecord.idPackingOrder = this.idPackingOrder;

    this._packingService.createPackingRecord(packingRecord).subscribe(
      response => {
        if (response.code === 0) {
          this.idPackingList = response.content.idPackingList;
          $('#cantidad').modal('hide');
          this.showAllItems();
        } else {
          this.processDeliveryStatus = 'error';
          this.deliveryErrorMessage = response.content;

          if (response.code == -2) {
            $('#clean_confirmation').modal({
              backdrop: 'static',
              keyboard: false,
              show: true
            });
          }
        }
      },
      error => {
        console.error('Ocurrio un error creando el packing record.', error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  private reset() {
    this.binCode = '';
    this.itemCode = '';
    this.itemCodeFather = '';
    this.itemName = '';
    this.itemQuantity = null;
    this.isVisibleItemCode = false;
    this.exitMessage = '';
    this.errorMessage = '';
    this.errorMessageModal = '';
    this.orderNumber = 0;
    this.qtyBox = 0;
    this.clearSessionHistory()
  }

  private isPackingComplete() {
    this._packingService.arePackingOrdersComplete().subscribe(
      response => {
        this.packingOrdersComplete = response.content;
      }, error => {
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public setIdPackingOrder() {
    this.idPackingOrder = 0;
    for (let i = 0; i < this.ordersList.length; i++) {
      if (this.ordersList[i][1] == this.selectedOrder) {
        this.idPackingOrder = Number(this.ordersList[i][0]);
        break;
      }
    }
    this.showAllItems();
  }

  public showAllItems() {
    this.errorMessage = '';

    const idPackingOrder = Number(this.idPackingOrder);
    const selectedOrder = Number(this.selectedOrder);

    // Validar antes de mostrar el modal (evita llamar el servicio con valores no numéricos, ej. un itemCode)
    if (isNaN(idPackingOrder) || isNaN(selectedOrder) || idPackingOrder <= 0 || selectedOrder <= 0) {
      if (selectedOrder > 0) {
        console.warn('idPackingOrder inválido para la orden', selectedOrder, ':', this.idPackingOrder);
      }
      return;
    }

    // Mostrar modal de procesamiento
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });

    this.orderItemsList = new Array<any>();

    // Consultar artículos de la orden
    this._packingService.listOrderItems(this.idPackingOrder, this.selectedOrder).finally(
      () => {
        $('#modal_transfer_process').modal('hide');
        this.cleanupModalBackdrop();
      }).subscribe(
        response => {
          if (response.code === 0) {
            this.exitMessage = response.content;
            this.start();
            this.loadCustomers();
          } else if (response.code === 1) {
            // El setter de orderItemsList agrupa automáticamente por itemCodeFather
            this.orderItemsList = response.content;
            // Actualizar listado de cajas utilizadas
            this.getUsedBoxesList();
          } else {
            this.errorMessage = response.content;
            this.loadCustomers();
          }
        },
        error => {
          console.error('Error consultando artículos:', error);
          this.errorMessage = 'Lo sentimos. Se produjo un error al consultar los artículos.';
          this.redirectIfSessionInvalid(error);
        }
      );
  }

  public createDelivery() {
    $('#close_confirmation').modal('hide');
    this.processDeliveryStatus = 'inprogress';
    this.processClosePackingOrderStatus = 'none';
    this.processPrintLabelsStatus = 'none';
    this.processInvoiceStatus = 'none';
    this.processOrderLinkStatus = 'none';
    this.deliveryErrorMessage = '';
    localStorage.setItem('selectedOrder', JSON.stringify(this.selectedOrder));

    $('#process_status').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });

    this._packingService.createDelivery(this.idPackingOrder).subscribe(
      response => {
        if (response.code == 0) {
          this.processDeliveryStatus = 'done';
          //cerrando packing
          this.closePackingOrder(this.idPackingOrder, this.identity.username);
          this.idPackingOrder = 0;
          this.customersListDisabled = true;
          this.docEntryDelivery = response.content;
          this.closePackingOrder(this.idPackingOrder, this.identity.username);
        } else {
          this.processDeliveryStatus = 'error';
          this.deliveryErrorMessage = response.content;
          if (response.code == -2) {
            $('#process_status').modal('hide');
            $('#clean_confirmation').modal({
              backdrop: 'static',
              keyboard: false,
              show: true
            });
          }
        }
      },
      error => {
        this.processDeliveryStatus = 'error';
        this.deliveryErrorMessage = 'Ocurrió un error al crear el documento de entrega en SAP. ';
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public cleanPacking() {
    $('#clean_confirmation').modal('hide');
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });
    this._packingService.cleanPackingOrder(this.idPackingOrder).subscribe(
      response => {
        $('#modal_transfer_process').modal('hide');
        this._router.navigate(['/']);
      }, error => {
        console.error(error);
        this.redirectIfSessionInvalid(error);
        $('#modal_transfer_process').modal('hide');
        this._router.navigate(['/']);
      }
    );
  }

  public loadPrinters() {
    $('#close_confirmation').modal('hide');
    this._printService.listEnabledPrinters().subscribe(
      response => {
        if (response.code == 0) {
          this.printersList = response.content;
          $('#modal_transfer_process').modal('hide');
          $('#printer_selection').modal('show');
        }
      }, error => {
        console.error(error);
        $('#modal_transfer_process').modal('hide');
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  private closePackingOrder(idPackingOrder: number, username: string) {
    this.processClosePackingOrderStatus = 'inprogress';
    this._packingService.closePackingOrder(idPackingOrder, username).subscribe(
      response => {
        this.processClosePackingOrderStatus = 'done';
        this.reset();
        this.start();
        this.ngOnInit();
      }, error => {
        this.processClosePackingOrderStatus = 'error';
        console.error("Ocurrio un error cerrando el packing.", error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public getUrlReport(documento: string, origen: string) {
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });
    const selectedOrder = JSON.parse(localStorage.getItem('selectedOrder') || 'null');
    let printReportDTO = {
      "id": selectedOrder, "copias": 0, "documento": documento, "companyName": this.identity.selectedCompany, "origen": origen, "imprimir": false
    }
    this._reportService.generateReport(printReportDTO).subscribe(
      response => {
        if (response.code == 0) {
          const landingUrl = this.urlShared + this.identity.selectedCompany + "/" + documento + "/" + selectedOrder + ".pdf";
          window.open(landingUrl);
        }
        $('#modal_transfer_process').modal('hide');
      },
      error => {
        console.error('Ocurrio un error al guardar la lista de empaque.', error);
        $('#modal_transfer_process').modal('hide');
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public openReport(documento: string, origen: string) {
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });
    if (this.orderNumber != null) {
      let printReportDTO = {
        "id": this.orderNumber, "copias": 0, "documento": documento, "companyName": this.identity.selectedCompany, "origen": origen, "imprimir": false, "filtro": "Orden"
      }
      this._reportService.generateReport(printReportDTO).subscribe(
        response => {
          if (response.code == 0) {
            let landingUrl = this.urlShared + this.identity.selectedCompany + "/" + documento + "/" + this.orderNumber + ".pdf";
            window.open(landingUrl);
          }
          $('#modal_transfer_process').modal('hide');
        },
        error => {
          console.error('Ocurrio un error al guardar la lista de empaque.', error);
          $('#modal_transfer_process').modal('hide');
          this.redirectIfSessionInvalid(error);
        }
      );
    }
  }

  public checkOut() {
    this._router.navigate(['/check-out']);
  }

  public modal() {
    this.processDeliveryStatus = 'done';
    this.processClosePackingOrderStatus = 'done';
    this.processInvoiceStatus = 'done';
    this.processOrderLinkStatus = 'done';
    $('#process_status').modal('show');
  }

  public createInvoice() {
    this.deliveryErrorMessage = "";
    this.processInvoiceStatus = 'inprogress';
    this.processOrderLinkStatus = 'none';

    const invoiceExpressDTO = {
      'docNumDelivery': this.docEntryDelivery,
      'slpCode': null
    }

    this._invoiceService.createInvoice(invoiceExpressDTO).subscribe(
      response => {
        if (response.code == 0) {
          this.processInvoiceStatus = 'done';
          this.docEntryInvoice = response.content;
          this.processOrderLinkStatus = 'error';
        } else {
          this.processInvoiceStatus = 'error';
          this.deliveryErrorMessage = response.content + ". Inténtelo creandola desde SAP.";
        }
      },
      error => {
        this.processInvoiceStatus = 'error';
        this.deliveryErrorMessage = "Error creando factura por favor inténtelo mas tarde.";
        console.error("Ocurrio un error al crear la factura.", error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public createOrderCubic() {
    this.processOrderLinkStatus = 'inprogress';
    this._cubicService.addOrder(this.docEntryInvoice).subscribe(
      response => {
        this.processOrderLinkStatus = 'done';
        this.idCubic = response.data.respuestas.id;
      }, error => {
        this.processOrderLinkStatus = 'error';
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public createPurchaseInvoice(docNum: number) {
    this._motorepuestoService.postCreatePurchaseInvoice(docNum).subscribe(
      response => {
        console.log(response);
      }, error => {
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public inProgress() {
    return this.processClosePackingOrderStatus === 'inprogress'
      || this.processDeliveryStatus === 'inprogress'
      || this.processInvoiceStatus === 'inprogress'
      || this.processPrintLabelsStatus === 'inprogress'
      || this.processOrderLinkStatus === 'inprogress';
  }

  public selectItem(orderList: any) {
    this.errorMessage = '';
    this.errorMessageModal = '';
    if (this.schema == 'REDPLAS') {
      this.itemCodeFather = orderList[3];
      this.itemCode = orderList[7];
    } else {
      this.itemCodeFather = orderList[3];
      this.itemCode = orderList[3];
    }

    this.binCode = orderList[0];
    this.picked = orderList[2];
    this.dscripction = orderList[7];

    if (this.picked > 0) {
      this.itemQuantity = null;
      this.qtyBox = 0;
      $('#cantidad').modal('show');
      $('#input_packedQuantity').focus();
    }

    this.isVisibleItemCode = true;
    this.customersListDisabled = true;
  }

  public cleanItemTable() {
    this.itemCode = '';
    this.itemCodeFather = '';
    this.itemName = '';
    this.binCode = '';
    this.itemQuantity = null;
    this.isVisibleItemCode = false;
    this.qtyBox = 0;
    this.customersListDisabled = false;
    this.exitMessage = '';
    this.errorMessage = '';
    this.errorMessageModal = '';
    this.nextOrden();
  }

  public selectItemMagicTable(specialPacking: any) {
    this.selectedCustomer = specialPacking[0];
    this.selectedOrder = specialPacking[2];
    this.itemCode = specialPacking[3];
    this.itemName = specialPacking[9];
    this.binCode = specialPacking[5];
    this.idPackingOrder = specialPacking[8];

    this.loadCustomerOrders();

    $('#magicTable').modal('hide');
    $('#cantidad').modal('show');

    this.isVisibleItemCode = true;
  }

  public nextOrden() {
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });
    this._packingService.cancelPackingOrder(this.idPackingOrder).subscribe(
      response => {
        this.customersListDisabled = false;
        this.ordersList = new Array<any>();
        this.orderItemsList = new Array<any>();
        this.boxes = new Array<PackingBox>();
        this.selectedBox = new PackingBox();
        this.selectedBoxItems = this.selectedBox.items;
        this.selectedCustomer = '';
        this.selectedOrder = 0;
        this.specialPacking = new Array<any>();
        this.errorMessage = '';
        $('#modal_transfer_process').modal('hide');
      }, error => {
        console.error(error);
        $('#modal_transfer_process').modal('hide');
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public expressPack() {
    if (!this.orderItemsList || this.orderItemsList.length === 0) {
      this.errorMessage = 'La orden no contiene artículos para empacar.';
      return;
    }

    // Filtrar artículos pendientes por empacar
    const pendingItems = this.orderItemsList.filter(item =>
      Number(item[6]) === 0 && Number(item[2]) > 0
    );

    // Si todos los artículos ya fueron empacados,
    // permitir continuar con la confirmación
    if (pendingItems.length === 0) {
      this.errorMessage = '';
      $('#close_confirmation').modal('show');
      return;
    }

    // Mostrar modal de procesamiento
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });

    const requests = [];

    for (let i = 0; i < pendingItems.length; i++) {
      const item = pendingItems[i];

      const packingRecord = new PackingRecord();

      packingRecord.idPackingList = this.idPackingList;
      packingRecord.binCode = item[0];

      if (this.schema === 'REDPLAS') {
        packingRecord.itemCode = item[7];
        packingRecord.itemCodeFather = item[3];
      } else {
        packingRecord.itemCode = item[3];
        packingRecord.itemCodeFather = item[3];
      }

      packingRecord.itemName = this.itemName;
      packingRecord.quantity = Number(item[2]);
      packingRecord.boxNumber = 1;
      packingRecord.customerId = this.selectedCustomer;
      packingRecord.orderNumber = this.selectedOrder;
      packingRecord.employee = this.identity.username;
      packingRecord.idPackingOrder = this.idPackingOrder;

      requests.push(
        this._packingService.createPackingRecord(packingRecord)
      );
    }

    // Ejecutar todas las solicitudes y esperar su finalización
    Observable.forkJoin(requests).subscribe(
      responses => {
        const hasErrors = responses.some((response: any) => response.code < 0);
        $('#modal_transfer_process').modal('hide');
        if (hasErrors) {
          this.errorMessage = 'Algunos artículos no pudieron ser empacados.';
          return;
        }
        // Mostrar confirmación solamente cuando finalicen las solicitudes
        $('#close_confirmation').modal('show');
      },
      error => {
        $('#modal_transfer_process').modal('hide');
        this.errorMessage = 'Lo sentimos. Se produjo un error interno.';
        console.error('Ocurrió un error creando el expressPack.', error);
      }
    );

  }

  public getReprintOrder() {
    this.reset();
    this.printersList = new Array<Printer>();
    $("#reimprimir").modal('show');
    $("#orderNumber").focus();

    this._printService.listEnabledPrinters().subscribe(
      response => {
        if (response.code == 0) {
          this.printersList = response.content;
        }
      }, error => {
        console.error(error);
        this.redirectIfSessionInvalid(error);
      }
    );

    if (this.identity.selectedCompany.includes('VARROC')) {
      this.disabledAutoBox = true;
    } else {
      this.disabledAutoBox = false;
    }
  }

  public reprintOrder() {
    $("#reimprimir").modal('hide');
    $('#modal_transfer_process').modal({ backdrop: 'static', keyboard: false, show: true });

    if (this.orderNumber == null || this.orderNumber <= 0 ||
      this.qtyBox == null || this.qtyBox <= 0 ||
      this.selectedPrinter == null || this.selectedPrinter.length <= 0) {
      $('#modal_transfer_process').modal('hide');
      this.errorMessage = 'Debe ingresar todos los datos obligatorios.';
      return;
    }
    if (this.qtyBox.toString().length >= 3) {
      $('#modal_transfer_process').modal('hide');
      this.errorMessage = 'Error, demasiadas etiquetas para imprimir.';
      return;
    }

    var companyName = (this.identity && this.identity.selectedCompany) ? this.identity.selectedCompany : 'IGB';

    this._invoiceService.getPrinterSessions(Number(this.orderNumber), companyName).subscribe(
      response => {
        var prev = (response && response.content) ? response.content : [];

        if (prev.length > 0) {
          var totalBoxes = 0;
          for (var i = 0; i < prev.length; i++) {
            var n = Number(prev[i].u_box_qty);
            if (!isNaN(n)) { totalBoxes += n; }
          }
          var last = prev[0];

          this.prevSessions = prev;
          this.prevSessionsCount = prev.length;
          this.prevTotalBoxes = totalBoxes;
          this.prevLastAt = (last && last.u_created_at) ? new Date(last.u_created_at).toLocaleString() : 'N/D';
          this.prevLastUser = (last && last.u_username) ? last.u_username : 'N/D';
          this.prevLastPrinter = (last && last.u_printer_name) ? last.u_printer_name : 'N/D';

          $('#modal_transfer_process').modal('hide');
          $('#confirm_reprint').modal('show');
          return;
        }

        this._printAndLog();
      },
      error => {
        console.error('Error consultando sesiones previas:', error);
        $('#modal_transfer_process').modal('hide');
        this.errorMessage = 'No fue posible validar sesiones previas de impresión.';
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public resetSesionId() {
    this.errorMessage = '';
    this.exitMessage = '';
    this.warnMessageOrdersByInvoice = '';
    $('#process_status').modal('hide');
    this.deliveryErrorMessage = "";
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });
    this._healthchekService.resetSessionId().subscribe(
      response => {
        $('#modal_transfer_process').modal('hide');
        $('#modal_error').modal('hide');
      },
      error => {
        this.errorMessage = "";
        $('#modal_transfer_process').modal('hide');
        console.error("Ocurrio un error al reiniciar los sesion Id", error);
        this.errorMessage = "Ocurrio un error al reiniciar los sesion Id";
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public listOrdersPendingByInvoice() {
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });

    this.selectedSalesPerson = '';
    this.listSalesPersonActive();

    this.warnMessageOrdersByInvoice = '';
    this.errorMessage = '';
    this.exitMessage = '';
    this.ordersByInvoice = new Array<any>();

    this._packingService.findOrdersPendingByInvoice().subscribe(
      response => {
        if (response.code == 0) {
          $('#modal_delivery_pending').modal('show');
          this.ordersByInvoice = response.content;
          if (this.ordersByInvoice.length <= 0) {
            this.warnMessageOrdersByInvoice = 'No se encontraron ordenes para facturar.';
          }
          $('#modal_transfer_process').modal('hide');
        } else {
          this.warnMessageOrdersByInvoice = 'Ocurrio un error listando las ordenes.';
          $('#modal_transfer_process').modal('hide');
        }
      }, error => {
        console.error("Ocurrio un error listando las ordenes pendientes por factuar.", error);
        $('#modal_transfer_process').modal('hide');
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public createInvoiceByDelivery(i: number) {
    $('#modal_transfer_process').modal({
      backdrop: 'static',
      keyboard: false,
      show: true
    });

    const invoiceExpressDTO = {
      'docNumDelivery': this.ordersByInvoice[i][0],
      'slpCode': this.selectedSalesPerson
    }

    this._invoiceService.createInvoice(invoiceExpressDTO).subscribe(
      response => {
        if (response.code == 0) {
          this.exitMessage = "Factura #[" + response.content + "] creada éxitosamente.";

          //TODO: Solo se crea factura de compra cuando el cliente es Motorepuesto.com
          if (this.ordersByInvoice[i][6] == 'C900998242') {
            this.createPurchaseInvoice(response.content);
          }

          $('#modal_transfer_process').modal('hide');
        } else {
          this.errorMessage = response.content;
          $('#modal_transfer_process').modal('hide');
        }
      }, error => {
        console.error("Ocurrio un error creando la factura.", error);
        $('#modal_transfer_process').modal('hide');
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public fetchOrderDocsByOrder() {
    this.orderDocError = '';
    this.orderDocResult = new OrderDoc();
    const order = Number(this.orderLookupNumber);
    if (!order || order <= 0) {
      this.orderDocError = 'Ingresa un número de pedido válido.';
      return;
    }
    this.orderDocLoading = true;
    this._packingService.getOrderDocs(this.identity.selectedCompany, order).subscribe(
      response => {
        this.orderDocLoading = false;
        if (response && response.code === 0) {
          if (response.content) {
            this.orderDocResult = response.content;
          } else {
            this.orderDocError = 'No se encontraron documentos para este pedido.';
          }
        } else {
          this.orderDocError = 'Error consultando documentos.';
        }
      },
      error => {
        console.error('Error consultando documentos:', error);
        this.orderDocLoading = false;
        this.orderDocError = 'Error consultando documentos.';
        this.redirectIfSessionInvalid(error);
      }
    );
  }

  public getScrollTop() {
    document.body.scrollTop = 0;
    document.documentElement.scrollTop = 0;
  }

  public clearOrderDocsModal() {
    this.orderLookupNumber = '';
    this.orderDocError = '';
    this.orderDocResult = new OrderDoc();
    this.orderDocLoading = false;
  }

  private clearSessionHistory() {
    this.histLoaded = false;
    this.prevSessions = [];
    this.prevSessionsCount = 0;
    this.prevTotalBoxes = 0;
    this.prevLastAt = '';
    this.prevLastUser = '';
    this.prevLastPrinter = '';
    this.lastHistoryForOrder = 0;
  }
}
